import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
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

import { Chip } from '../components/Chip';
import { HojaCalendario } from '../components/comida/HojaCalendario';
import { GraficoMedida } from '../components/peso/GraficoMedida';
import { GraficoPeso } from '../components/peso/GraficoPeso';
import { usePerfil, usePerfilActual } from '../estado/Perfil';
import { useMedidas } from '../estado/Medidas';
import { usePeso } from '../estado/Peso';
import { etiquetaDia } from '../lib/comida/diario';
import { cambioCintura, puntosMedida, textoCambioCm } from '../lib/graficoMedidas';
import { desdeDelRango, RANGOS_GRAFICO, type RangoGrafico } from '../lib/graficoPeso';
import { textoAproximado, textoCm } from '../lib/grasaCorporal';
import { claveDia } from '../lib/pasosManuales';
import {
  anotarPeso,
  cambioTendencia,
  leerKg,
  mensajeActualizarPerfil,
  momentoParaAnotar,
  primerDiaParaAnotar,
  ofrecerActualizarPerfil,
  tendenciaPeso,
  textoCambio,
  textoKg,
  type RegistroPeso,
} from '../lib/peso';
import { colores, espacios, radios } from '../theme/tema';

const ERROR_KG = 'Escribí un peso entre 30 y 300 kg.';

// Peso: anotar el de hoy, la tendencia (sin juicio: ni bien ni mal), el gráfico y los registros para editar o
// borrar. Nunca se pide ni se insiste: se anota cuando uno quiere.
export function PesoScreen({ onVolver, onAbrirMedidas }: { onVolver: () => void; onAbrirMedidas: () => void }) {
  const insets = useSafeAreaInsets();
  const perfil = usePerfilActual();
  const { guardar } = usePerfil();
  const { pesos, anotar, editar, borrar } = usePeso();
  const { mediciones } = useMedidas();
  const hoy = claveDia(new Date());
  const [texto, setTexto] = useState('');
  // Para qué día se anota: hoy, salvo que se elija otro (anterior) en el calendario.
  const [diaElegido, setDiaElegido] = useState(hoy);
  const [calendario, setCalendario] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rango, setRango] = useState<RangoGrafico>('1m');
  const [editando, setEditando] = useState<RegistroPeso | null>(null);

  const puntos = useMemo(() => tendenciaPeso(pesos), [pesos]);
  const ultimo = puntos[puntos.length - 1];
  const yaAnotado = pesos.find((p) => p.dia === diaElegido);
  const etiquetaElegido = etiquetaDia(diaElegido, hoy);
  const diasConPeso = useMemo(() => new Set(pesos.map((p) => p.dia)), [pesos]);
  const semana = cambioTendencia(puntos, hoy, 7);
  const mes = cambioTendencia(puntos, hoy, 30);
  // Los gráficos de cintura y grasa van debajo del del peso, con el mismo rango y desde el mismo día.
  const primeraMedicion = mediciones[0]?.dia;
  const desde = desdeDelRango(puntos, rango, hoy, primeraMedicion);
  const ultimaMedicion = mediciones[mediciones.length - 1];
  const cintura = cambioCintura(mediciones, desde, hoy);

  // Después de anotar o editar el peso más reciente: se ofrece (no se cambia solo) usarlo en el perfil.
  const ofrecerPerfil = (registros: readonly RegistroPeso[], dia: string, kg: number) => {
    if (!ofrecerActualizarPerfil(registros, dia, perfil.pesoKg)) return;
    Alert.alert('¿Actualizar el peso de tu perfil?', mensajeActualizarPerfil(perfil, kg), [
      { text: 'Ahora no', style: 'cancel' },
      { text: 'Actualizar', onPress: () => guardar({ ...perfil, pesoKg: kg }) },
    ]);
  };

  const vacio = texto.trim() === '';
  const anotarHoy = () => {
    if (vacio) return;
    const kg = leerKg(texto);
    if (kg === null) {
      setError(ERROR_KG);
      return;
    }
    Keyboard.dismiss();
    setError(null);
    setTexto('');
    const momento = momentoParaAnotar(new Date(), diaElegido);
    setDiaElegido(hoy);
    const dia = anotar(kg, momento);
    ofrecerPerfil(anotarPeso(pesos, { kg, dia, medido: momento.toISOString() }, 'nuevo'), dia, kg);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.pantalla, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.encabezado}>
        <Pressable
          onPress={onVolver}
          hitSlop={8}
          style={({ pressed }) => [styles.botonRedondo, pressed && styles.presionado]}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <Ionicons name="chevron-back" size={20} color={colores.texto} />
        </Pressable>
        <Text style={styles.titulo} accessibilityRole="header">
          Peso
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + espacios.l }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.tarjeta}>
          <View style={styles.filaTitulo}>
            <Text style={styles.etiqueta}>Anotar peso</Text>
            <Pressable
              onPress={() => setCalendario(true)}
              hitSlop={6}
              style={({ pressed }) => [styles.botonFecha, pressed && styles.presionado]}
              accessibilityRole="button"
              accessibilityLabel={`Para ${etiquetaElegido}. Elegir otro día`}
            >
              <Ionicons name="calendar-outline" size={16} color={colores.texto} />
              <Text style={styles.textoFecha}>{etiquetaElegido}</Text>
            </Pressable>
          </View>
          <View style={styles.filaAnotar}>
            <View style={styles.campo}>
              <TextInput
                value={texto}
                onChangeText={(t) => {
                  setTexto(t);
                  setError(null);
                }}
                placeholder={ultimo ? textoKg(ultimo.kg) : '70,0'}
                placeholderTextColor={colores.textoSecundario}
                keyboardType="decimal-pad"
                returnKeyType="done"
                onSubmitEditing={anotarHoy}
                style={styles.entrada}
                accessibilityLabel="Peso de hoy en kilos"
              />
              <Text style={styles.unidad}>kg</Text>
            </View>
            <Pressable
              onPress={anotarHoy}
              disabled={vacio}
              style={({ pressed }) => [styles.botonAnotar, vacio && styles.apagado, pressed && styles.presionado]}
              accessibilityRole="button"
              accessibilityState={{ disabled: vacio }}
            >
              <Text style={styles.textoAnotar}>Anotar</Text>
            </Pressable>
          </View>
          {error ? (
            <Text style={styles.error}>{error}</Text>
          ) : (
            yaAnotado && (
              <Text style={styles.ayuda}>
                {diaElegido === hoy
                  ? `Hoy anotaste ${textoKg(yaAnotado.kg)} kg.`
                  : `Para ${etiquetaElegido.charAt(0).toLowerCase()}${etiquetaElegido.slice(1)} ya anotaste ${textoKg(yaAnotado.kg)} kg.`}{' '}
                Si anotás otro, lo reemplaza.
              </Text>
            )
          )}
        </View>

        <Pressable
          onPress={onAbrirMedidas}
          style={({ pressed }) => [styles.tarjeta, styles.filaEnlace, pressed && styles.presionado]}
          accessibilityRole="button"
        >
          <View style={styles.flex}>
            <Text style={styles.textoEnlace}>Medidas y grasa corporal</Text>
            <Text style={styles.ayuda}>Con una cinta métrica: cuello y cintura{perfil.sexo === 'mujer' ? ', y cadera' : ''}.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colores.textoSecundario} />
        </Pressable>

        {ultimo && (
          <View style={styles.tarjeta}>
            <Text style={styles.etiqueta}>Tendencia</Text>
            <Text style={styles.tendencia}>
              {textoKg(ultimo.tendencia)}
              <Text style={styles.unidadGrande}> kg</Text>
            </Text>
            <View style={styles.filaCambios}>
              <Cambio titulo="Última semana" kg={semana} />
              <Cambio titulo="Último mes" kg={mes} />
            </View>
            <Text style={styles.ayuda}>
              La tendencia suaviza las subidas y bajadas de un día (agua, sal, la hora): muestra hacia dónde vas.
            </Text>
          </View>
        )}

        {(ultimo || ultimaMedicion) && (
          <View style={styles.tarjeta}>
            <View style={styles.rangos}>
              {RANGOS_GRAFICO.map((r) => (
                <Chip key={r.id} texto={r.texto} activo={rango === r.id} onPress={() => setRango(r.id)} />
              ))}
            </View>
            {ultimo && (
              <>
                <Text style={styles.tituloGrafico}>Peso</Text>
                <GraficoPeso puntos={puntos} rango={rango} hoy={hoy} inicio={primeraMedicion} />
                <View style={styles.leyenda}>
                  <View style={styles.itemLeyenda}>
                    <View style={styles.punto} />
                    <Text style={styles.textoLeyenda}>Peso del día</Text>
                  </View>
                  <View style={styles.itemLeyenda}>
                    <View style={styles.raya} />
                    <Text style={styles.textoLeyenda}>Tendencia</Text>
                  </View>
                </View>
              </>
            )}
            {ultimaMedicion && (
              <>
                <View style={[styles.encabezadoGrafico, ultimo && styles.separadoGrafico]}>
                  <Text style={styles.tituloGrafico}>Cintura</Text>
                  <Text style={styles.valorGrafico}>
                    {textoCm(ultimaMedicion.cinturaCm)} cm{cintura !== null ? ` · ${textoCambioCm(cintura)}` : ''}
                  </Text>
                </View>
                <GraficoMedida puntos={puntosMedida(mediciones, 'cintura')} serie="cintura" desde={desde} hoy={hoy} />
                <View style={[styles.encabezadoGrafico, styles.separadoGrafico]}>
                  <Text style={styles.tituloGrafico}>Grasa corporal estimada</Text>
                  <Text style={styles.valorGrafico}>{textoAproximado(ultimaMedicion.porcentaje)}</Text>
                </View>
                <GraficoMedida puntos={puntosMedida(mediciones, 'grasa')} serie="grasa" desde={desde} hoy={hoy} />
                <Text style={styles.ayuda}>
                  La barra gris es el rango probable de cada estimación: cambios más chicos que eso pueden ser de la
                  medición. La cintura sirve sola, aunque el peso no se mueva.
                </Text>
              </>
            )}
          </View>
        )}

        {ultimo ? (
          <View style={styles.seccion}>
            <Text style={styles.tituloSeccion}>Registros</Text>
            <View style={styles.tarjetaLista}>
              {[...pesos].reverse().map((p, i) => (
                <Pressable
                  key={p.id}
                  onPress={() => setEditando(p)}
                  style={({ pressed }) => [styles.filaRegistro, i > 0 && styles.separador, pressed && styles.presionado]}
                  accessibilityRole="button"
                  accessibilityHint="Editar o borrar"
                >
                  <Text style={styles.diaRegistro}>{etiquetaDia(p.dia, hoy)}</Text>
                  <Text style={styles.kgRegistro}>{textoKg(p.kg)} kg</Text>
                  <Ionicons name="chevron-forward" size={16} color={colores.textoSecundario} />
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <Text style={styles.ayuda}>
            Cuando anotes tu peso vas a ver la tendencia y el gráfico. Anotalo cuando quieras: no hace falta todos los
            días.
          </Text>
        )}
      </ScrollView>

      <HojaCalendario
        abierta={calendario}
        dia={diaElegido}
        hoy={hoy}
        marcados={diasConPeso}
        textoMarcado="con peso"
        primerDia={primerDiaParaAnotar(hoy)}
        onElegir={(d) => {
          setDiaElegido(d);
          setError(null);
          setCalendario(false);
        }}
        onCerrar={() => setCalendario(false)}
      />

      <HojaEditarPeso
        registro={editando}
        hoy={hoy}
        onCerrar={() => setEditando(null)}
        onGuardar={(r, kg) => {
          editar(r.id, kg);
          setEditando(null);
          ofrecerPerfil(
            pesos.map((p) => (p.id === r.id ? { ...p, kg } : p)),
            r.dia,
            kg,
          );
        }}
        onBorrar={(r) => {
          borrar(r.id);
          setEditando(null);
        }}
      />
    </KeyboardAvoidingView>
  );
}

function Cambio({ titulo, kg }: { titulo: string; kg: number | null }) {
  return (
    <View style={styles.cambio}>
      <Text style={styles.etiqueta}>{titulo}</Text>
      <Text style={styles.valorCambio}>{kg === null ? '—' : textoCambio(kg)}</Text>
    </View>
  );
}

interface HojaEditarPesoProps {
  registro: RegistroPeso | null;
  hoy: string;
  onCerrar: () => void;
  onGuardar: (registro: RegistroPeso, kg: number) => void;
  onBorrar: (registro: RegistroPeso) => void;
}

function HojaEditarPeso({ registro, hoy, onCerrar, onGuardar, onBorrar }: HojaEditarPesoProps) {
  return (
    <Modal visible={registro !== null} transparent animationType="fade" onRequestClose={onCerrar}>
      {registro && (
        <EditorPeso
          key={registro.id}
          registro={registro}
          hoy={hoy}
          onCerrar={onCerrar}
          onGuardar={onGuardar}
          onBorrar={onBorrar}
        />
      )}
    </Modal>
  );
}

function EditorPeso({ registro, hoy, onCerrar, onGuardar, onBorrar }: HojaEditarPesoProps & { registro: RegistroPeso }) {
  const [texto, setTexto] = useState(textoKg(registro.kg));
  const [error, setError] = useState<string | null>(null);
  const dia = etiquetaDia(registro.dia, hoy);

  const guardarCambio = () => {
    const kg = leerKg(texto);
    if (kg === null) setError(ERROR_KG);
    else onGuardar(registro, kg);
  };
  const confirmarBorrado = () =>
    Alert.alert(`¿Borrar el peso de ${dia}?`, undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => onBorrar(registro) },
    ]);

  return (
    <KeyboardAvoidingView style={styles.fondoHoja} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onCerrar} accessibilityLabel="Cerrar" />
      <View style={styles.hoja}>
        <Text style={styles.tituloHoja}>{dia}</Text>
        <View style={styles.campo}>
          <TextInput
            value={texto}
            onChangeText={(t) => {
              setTexto(t);
              setError(null);
            }}
            keyboardType="decimal-pad"
            autoFocus
            selectTextOnFocus
            style={styles.entrada}
            accessibilityLabel={`Peso de ${dia} en kilos`}
          />
          <Text style={styles.unidad}>kg</Text>
        </View>
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable
          onPress={guardarCambio}
          style={({ pressed }) => [styles.botonAnotar, styles.botonAncho, pressed && styles.presionado]}
          accessibilityRole="button"
        >
          <Text style={styles.textoAnotar}>Guardar</Text>
        </Pressable>
        <View style={styles.filaHoja}>
          <Pressable onPress={onCerrar} hitSlop={8} accessibilityRole="button">
            <Text style={styles.textoSecundario}>Cancelar</Text>
          </Pressable>
          <Pressable onPress={confirmarBorrado} hitSlop={8} accessibilityRole="button">
            <Text style={styles.textoBorrar}>Borrar</Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  presionado: { opacity: 0.8 },
  flex: { flex: 1 },
  filaEnlace: { flexDirection: 'row', alignItems: 'center' },
  textoEnlace: { color: colores.texto, fontSize: 16, fontWeight: '700' },
  apagado: { opacity: 0.4 },
  encabezado: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacios.s + 4,
    paddingHorizontal: espacios.m,
    paddingTop: espacios.s,
    paddingBottom: espacios.s,
  },
  botonRedondo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: { color: colores.texto, fontSize: 28, fontWeight: '800' },
  contenido: { padding: espacios.m, gap: espacios.m },
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m + 4, gap: espacios.s + 4 },
  etiqueta: { color: colores.textoSecundario, fontSize: 13, fontWeight: '700' },
  filaTitulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espacios.s },
  botonFecha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radios.pill,
    backgroundColor: colores.tarjetaElevada,
  },
  textoFecha: { color: colores.texto, fontSize: 14, fontWeight: '700' },
  filaAnotar: { flexDirection: 'row', alignItems: 'center', gap: espacios.s + 4 },
  campo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colores.tarjetaElevada,
    borderRadius: radios.medio,
    paddingHorizontal: espacios.m,
    height: 52,
  },
  entrada: { flex: 1, color: colores.texto, fontSize: 22, fontWeight: '700', padding: 0 },
  unidad: { color: colores.textoSecundario, fontSize: 16, fontWeight: '700' },
  botonAnotar: {
    height: 52,
    paddingHorizontal: espacios.l,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonAncho: { alignSelf: 'stretch' },
  textoAnotar: { color: colores.textoSobreAcento, fontSize: 16, fontWeight: '800' },
  error: { color: colores.acentoSuave, fontSize: 13 },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  tendencia: { color: colores.texto, fontSize: 40, fontWeight: '800' },
  unidadGrande: { color: colores.textoSecundario, fontSize: 18, fontWeight: '700' },
  filaCambios: { flexDirection: 'row', gap: espacios.m },
  cambio: { flex: 1, backgroundColor: colores.tarjetaElevada, borderRadius: radios.medio, padding: espacios.s + 4, gap: 4 },
  valorCambio: { color: colores.texto, fontSize: 18, fontWeight: '800' },
  rangos: { flexDirection: 'row', gap: espacios.s },
  leyenda: { flexDirection: 'row', gap: espacios.m },
  encabezadoGrafico: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: espacios.s },
  separadoGrafico: { marginTop: espacios.s },
  tituloGrafico: { color: colores.texto, fontSize: 15, fontWeight: '800' },
  valorGrafico: { color: colores.textoSecundario, fontSize: 14, fontWeight: '700' },
  itemLeyenda: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: colores.textoSecundario },
  raya: { width: 16, height: 3, borderRadius: 2, backgroundColor: colores.acento },
  textoLeyenda: { color: colores.textoSecundario, fontSize: 12 },
  seccion: { gap: espacios.s + 4, marginTop: espacios.s },
  tituloSeccion: { color: colores.texto, fontSize: 20, fontWeight: '800' },
  tarjetaLista: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, paddingHorizontal: espacios.m + 4 },
  filaRegistro: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: espacios.s },
  separador: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colores.borde },
  diaRegistro: { flex: 1, color: colores.texto, fontSize: 15 },
  kgRegistro: { color: colores.texto, fontSize: 15, fontWeight: '800' },
  fondoHoja: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  hoja: {
    backgroundColor: colores.tarjeta,
    borderTopLeftRadius: radios.grande,
    borderTopRightRadius: radios.grande,
    padding: espacios.l,
    paddingBottom: espacios.l + espacios.m,
    gap: espacios.m,
  },
  tituloHoja: { color: colores.texto, fontSize: 20, fontWeight: '800' },
  filaHoja: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: espacios.s },
  textoSecundario: { color: colores.textoSecundario, fontSize: 15, fontWeight: '700' },
  textoBorrar: { color: colores.acentoSuave, fontSize: 15, fontWeight: '700' },
});
