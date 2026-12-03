import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvisoDeshacer } from '../components/coach/AvisoDeshacer';
import { HojaAgregarManual, type AbiertaManual } from '../components/comida/HojaAgregarManual';
import { HojaCalendario } from '../components/comida/HojaCalendario';
import { HojaPorcion } from '../components/comida/HojaPorcion';
import { MenuAgregar } from '../components/comida/MenuAgregar';
import { BarraProgreso } from '../components/progreso/Barras';
import { useComidas } from '../estado/Comidas';
import { useDatosDelDia } from '../estado/DatosDelDia';
import { useEntreno } from '../estado/Entreno';
import { useCoachHabilitado } from '../hooks/useCoachHabilitado';
import { DESHACER_MS } from '../lib/coach/acciones';
import { diasConComidas } from '../lib/comida/calendario';
import {
  copiarComida,
  diaComidas,
  etiquetaDia,
  NOMBRE_COMIDA,
  nutrientesRegistro,
  restarDias,
  sacarRegistros,
  type Comida,
  type RegistroComida,
  type SeccionDiario,
} from '../lib/comida/diario';
import { esAproximado } from '../lib/comida/alimentos';
import { diaAlSoltar, type PuntoToque } from '../lib/comida/gestoDia';
import { FUENTE_CORREGIDA } from '../lib/comida/aproximados';
import { detalleCantidad } from '../lib/comida/porciones';
import { kcalEntrenoDelDia } from '../lib/entreno/resumen';
import { formatearNumero } from '../lib/formato';
import { claveDia } from '../lib/pasosManuales';
import { metasNutricion } from '../lib/perfil';
import { armarResumenDia, kcalRestantes, porcentaje, type Meta } from '../lib/resumenDia';
import { colores, radios } from '../theme/tema';

// Los macros, como en Inicio: de más claro a más oscuro.
const COLOR_MACRO = { proteinas: '#F2F2F2', carbos: '#BDBDBD', grasas: '#8A8A8A' } as const;

interface ComidaScreenProps {
  onBuscar: (dia: string, comida: Comida) => void;
  onEscanear: (dia: string, comida: Comida) => void;
  onFoto: (dia: string, comida: Comida) => void;
}

// Diario del día: lo comido contra el objetivo (+ la actividad de ese día) y las 5 comidas.
export function ComidaScreen({ onBuscar, onEscanear, onFoto }: ComidaScreenProps) {
  const hoy = claveDia(new Date());
  const [dia, setDia] = useState(hoy);
  const [menu, setMenu] = useState<Comida | null>(null);
  const [calendario, setCalendario] = useState(false);
  const [manual, setManual] = useState<AbiertaManual | null>(null);
  // En iOS un modal no abre mientras otro se está cerrando: "Agregar manual" espera a que cierre el menú.
  const [manualPendiente, setManualPendiente] = useState<Comida | null>(null);
  const [editando, setEditando] = useState<RegistroComida | null>(null);
  // Desplegadas a mano; si no, se despliegan las que tienen algo.
  const [desplegadas, setDesplegadas] = useState<Partial<Record<Comida, boolean>>>({});
  // La última copia a hoy, mientras se puede deshacer.
  const [copia, setCopia] = useState<{ titulo: string; ids: string[]; vence: number } | null>(null);
  const insets = useSafeAreaInsets();
  const { width: ancho } = useWindowDimensions();

  // Deslizar entre días: sólo un gesto claramente horizontal y lejos de los bordes (el "atrás" del sistema).
  // Con los toques crudos, que llegan siempre: un PanResponder no anda porque el ScrollView no suelta el
  // toque una vez que scrolleó, y en un gesto horizontal siempre se cuela algo de scroll vertical.
  const inicioToque = useRef<PuntoToque | null>(null);
  const punto = (e: GestureResponderEvent): PuntoToque => ({
    x: e.nativeEvent.pageX,
    y: e.nativeEvent.pageY,
    t: e.nativeEvent.timestamp,
  });
  const empezarToque = (e: GestureResponderEvent) => {
    // Con dos dedos no es un deslizamiento.
    inicioToque.current = e.nativeEvent.touches.length === 1 ? punto(e) : null;
  };
  const terminarToque = (e: GestureResponderEvent) => {
    const inicio = inicioToque.current;
    inicioToque.current = null;
    if (inicio) setDia(diaAlSoltar(dia, hoy, inicio, punto(e), ancho));
  };

  const { registros, agregar, crearPropio, editar, borrar, corregirValores, reemplazarRegistros } = useComidas();
  const { perfil, config, totalDelDia } = useDatosDelDia();
  const { historial } = useEntreno();
  // La foto con IA es premium, con el mismo desbloqueo de desarrollo que el coach.
  const { habilitado: fotoHabilitada, desbloquearDev } = useCoachHabilitado();

  const delDia = useMemo(() => diaComidas(registros, dia), [registros, dia]);
  const conComidas = useMemo(() => diasConComidas(registros), [registros]);
  const { kcal, macros } = useMemo(
    () =>
      armarResumenDia({
        metaPasos: config.metaPasos,
        pasosAutomaticos: totalDelDia(dia).pasos,
        pasosManuales: 0,
        minutos: { hoy: 0, semana: 0 },
        perfil,
        kcalEntreno: kcalEntrenoDelDia(historial, dia),
        metas: metasNutricion(perfil),
        comido: delDia.totales,
      }),
    [config.metaPasos, totalDelDia, dia, perfil, historial, delDia.totales],
  );
  const disponible = kcal.objetivo + kcal.actividad;

  // Al vencer el deshacer, el aviso se va.
  useEffect(() => {
    if (!copia) return;
    const espera = setTimeout(() => setCopia((c) => (c === copia ? null : c)), Math.max(0, copia.vence - Date.now()));
    return () => clearTimeout(espera);
  }, [copia]);

  const copiarAHoy = (comida: Comida) => {
    const ahora = new Date();
    const r = copiarComida(registros, dia, comida, hoy, ahora, hoy);
    if (r.copiados.length === 0) return;
    reemplazarRegistros(r.registros);
    const n = r.copiados.length;
    setCopia({
      titulo: `${NOMBRE_COMIDA[comida].toLowerCase()} a hoy (${n} ${n === 1 ? 'alimento' : 'alimentos'})`,
      ids: r.copiados,
      vence: ahora.getTime() + DESHACER_MS,
    });
  };
  const restantes = kcalRestantes(kcal);

  return (
    <SafeAreaView style={styles.pantalla} edges={['top']}>
      <View
        style={styles.flex}
        onTouchStart={empezarToque}
        onTouchEnd={terminarToque}
        onTouchCancel={() => (inicioToque.current = null)}
      >
        <ScrollView contentContainerStyle={styles.contenido}>
          <View style={styles.encabezado}>
            <Text style={styles.titulo} accessibilityRole="header">
              Comida
            </Text>
            <View style={styles.navegacion}>
              <BotonDia icono="chevron-back" etiqueta="Día anterior" onPress={() => setDia(restarDias(dia, 1))} />
              <Pressable
              onPress={() => setCalendario(true)}
              hitSlop={6}
              style={({ pressed }) => [styles.botonFecha, pressed && styles.presionado]}
              accessibilityRole="button"
              accessibilityLabel={`${etiquetaDia(dia, hoy)}. Elegir otro día`}
            >
              <Ionicons name="calendar-outline" size={16} color={colores.texto} />
              <Text style={styles.dia}>{etiquetaDia(dia, hoy)}</Text>
            </Pressable>
              <BotonDia
                icono="chevron-forward"
                etiqueta="Día siguiente"
                deshabilitado={dia >= hoy}
                onPress={() => setDia(restarDias(dia, -1))}
              />
            </View>
          </View>

          {/* Resumen */}
          <View style={styles.tarjeta}>
            <View style={styles.filaKcal}>
              <Text style={styles.kcalComidas}>
                {formatearNumero(kcal.comidas)}
                <Text style={styles.kcalObjetivo}> / {formatearNumero(disponible)} kcal</Text>
              </Text>
              <Text style={[styles.quedan, restantes === 0 && styles.pasado]}>
                {restantes > 0
                  ? `Te quedan ${formatearNumero(restantes)}`
                  : `Pasaste ${formatearNumero(kcal.comidas - disponible)}`}
              </Text>
            </View>
            <BarraProgreso porcentaje={porcentaje(kcal.comidas, disponible)} />
            {kcal.actividad > 0 && (
              <Text style={styles.nota}>
                Objetivo {formatearNumero(kcal.objetivo)} + {formatearNumero(kcal.actividad)} de actividad
              </Text>
            )}
            <View style={styles.macros}>
              <Macro nombre="Proteínas" meta={macros.proteinas} color={COLOR_MACRO.proteinas} />
              <Macro nombre="Carbos" meta={macros.carbos} color={COLOR_MACRO.carbos} />
              <Macro nombre="Grasas" meta={macros.grasas} color={COLOR_MACRO.grasas} />
            </View>
          </View>

          {delDia.secciones.map((s) => (
            <Seccion
              key={s.comida}
              seccion={s}
              desplegada={desplegadas[s.comida] ?? s.registros.length > 0}
              onAlternar={() => setDesplegadas((d) => ({ ...d, [s.comida]: !(d[s.comida] ?? s.registros.length > 0) }))}
              onAgregar={() => setMenu(s.comida)}
              // Sólo mirando un día anterior y si hay algo para copiar.
              onCopiarAHoy={dia < hoy && s.registros.length > 0 ? () => copiarAHoy(s.comida) : null}
              onTocar={setEditando}
            />
          ))}
        </ScrollView>
      </View>

      {copia && (
        // Arriba de la barra de pestañas (flotante: 62 de alto + su margen).
        <View style={[styles.avisoCopia, { bottom: 62 + Math.max(insets.bottom, 10) + 8 }]}>
          <AvisoDeshacer
            prefijo="Copiado"
            titulo={copia.titulo}
            vence={copia.vence}
            onDeshacer={() => {
              reemplazarRegistros(sacarRegistros(registros, copia.ids));
              setCopia(null);
            }}
          />
        </View>
      )}

      <HojaCalendario
        abierta={calendario}
        dia={dia}
        hoy={hoy}
        conComidas={conComidas}
        onElegir={(d) => {
          setDia(d);
          setCalendario(false);
        }}
        onCerrar={() => setCalendario(false)}
      />

      <MenuAgregar
        comida={menu}
        onBuscar={(c) => onBuscar(dia, c)}
        onEscanear={(c) => onEscanear(dia, c)}
        onFoto={(c) => onFoto(dia, c)}
        onManual={(c) => (Platform.OS === 'ios' ? setManualPendiente(c) : setManual({ comida: c }))}
        fotoHabilitada={fotoHabilitada}
        onDesbloquearDev={desbloquearDev}
        onCerrar={() => setMenu(null)}
        onCerrado={() => {
          if (manualPendiente) setManual({ comida: manualPendiente });
          setManualPendiente(null);
        }}
      />

      <HojaAgregarManual
        abierta={manual}
        onAgregar={(c, alimento, cantidad, { guardar, favorito }) => {
          if (guardar) crearPropio(alimento, { favorito });
          agregar(dia, c, alimento, cantidad);
          setManual(null);
        }}
        onCerrar={() => setManual(null)}
      />

      <HojaPorcion
        abierta={editando && { alimento: editando.alimento, cantidad: editando.cantidad }}
        textoBoton="Guardar cambios"
        onConfirmar={(_, cantidad) => {
          if (editando) editar(editando.id, { cantidad });
          setEditando(null);
        }}
        onBorrar={() => {
          if (editando) borrar(editando.id);
          setEditando(null);
        }}
        onCorregirValores={(valores) => {
          if (!editando) return;
          corregirValores(editando.alimento.id, valores);
          // La hoja sigue abierta con los valores nuevos.
          setEditando({ ...editando, alimento: { ...editando.alimento, ...valores, fuente: FUENTE_CORREGIDA } });
        }}
        onCerrar={() => setEditando(null)}
      />
    </SafeAreaView>
  );
}

function BotonDia({
  icono,
  etiqueta,
  deshabilitado = false,
  onPress,
}: {
  icono: 'chevron-back' | 'chevron-forward';
  etiqueta: string;
  deshabilitado?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado}
      hitSlop={6}
      style={[styles.botonDia, deshabilitado && styles.apagado]}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: deshabilitado }}
    >
      <Ionicons name={icono} size={18} color={colores.texto} />
    </Pressable>
  );
}

function Macro({ nombre, meta, color }: { nombre: string; meta: Meta; color: string }) {
  return (
    <View style={styles.macro}>
      <Text style={styles.nombreMacro}>{nombre}</Text>
      <Text style={styles.valorMacro}>
        <Text style={styles.negrita}>{formatearNumero(meta.actual)}</Text> / {formatearNumero(meta.meta)} g
      </Text>
      <BarraProgreso porcentaje={porcentaje(meta.actual, meta.meta)} color={color} />
    </View>
  );
}

function Seccion({
  seccion,
  desplegada,
  onAlternar,
  onAgregar,
  onCopiarAHoy,
  onTocar,
}: {
  seccion: SeccionDiario;
  desplegada: boolean;
  onAlternar: () => void;
  onAgregar: () => void;
  onCopiarAHoy: (() => void) | null;
  onTocar: (r: RegistroComida) => void;
}) {
  const nombre = NOMBRE_COMIDA[seccion.comida];
  return (
    <View style={styles.tarjetaSeccion}>
      <View style={styles.filaSeccion}>
        <Pressable
          onPress={onAlternar}
          style={styles.tituloSeccion}
          accessibilityRole="button"
          accessibilityState={{ expanded: desplegada }}
          accessibilityLabel={`${nombre}, ${seccion.totales.kcal} kcal`}
        >
          <Ionicons name={desplegada ? 'chevron-down' : 'chevron-forward'} size={18} color={colores.textoSecundario} />
          <Text style={styles.nombreSeccion}>{nombre}</Text>
          <Text style={styles.kcalSeccion}>{formatearNumero(seccion.totales.kcal)} kcal</Text>
        </Pressable>
        {onCopiarAHoy && (
          <Pressable
            onPress={onCopiarAHoy}
            hitSlop={6}
            style={({ pressed }) => [styles.copiar, pressed && styles.presionado]}
            accessibilityRole="button"
            accessibilityLabel={`Copiar ${nombre.toLowerCase()} a hoy`}
          >
            <Ionicons name="copy-outline" size={15} color={colores.texto} />
            <Text style={styles.textoCopiar}>Copiar a hoy</Text>
          </Pressable>
        )}
        <Pressable
          onPress={onAgregar}
          hitSlop={6}
          style={({ pressed }) => [styles.mas, pressed && styles.presionado]}
          accessibilityRole="button"
          accessibilityLabel={`Agregar a ${nombre.toLowerCase()}`}
        >
          <Ionicons name="add" size={24} color={colores.texto} />
        </Pressable>
      </View>

      {desplegada &&
        (seccion.registros.length === 0 ? (
          <Text style={styles.vacio}>Todavía nada. Tocá + para agregar.</Text>
        ) : (
          seccion.registros.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => onTocar(r)}
              style={({ pressed }) => [styles.item, pressed && styles.presionado]}
              accessibilityRole="button"
              accessibilityHint="Editar la cantidad o borrar"
            >
              <View style={styles.flex}>
                <Text style={styles.nombreItem} numberOfLines={1}>
                  {r.alimento.nombre}
                </Text>
                <View style={styles.filaDetalle}>
                  <Text style={styles.detalleItem}>{detalleCantidad(r.alimento, r.cantidad)}</Text>
                  {esAproximado(r.alimento) && (
                    <Text style={styles.sello} accessibilityLabel="Valores aproximados">
                      aproximado
                    </Text>
                  )}
                </View>
              </View>
              <Text style={styles.kcalItem}>{formatearNumero(nutrientesRegistro(r).kcal)}</Text>
            </Pressable>
          ))
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  flex: { flex: 1 },
  presionado: { opacity: 0.7 },
  apagado: { opacity: 0.35 },
  contenido: { padding: 16, paddingBottom: 120, gap: 12 },
  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  titulo: { color: colores.texto, fontSize: 32, fontWeight: '800' },
  navegacion: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  botonDia: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dia: { color: colores.texto, fontSize: 15, fontWeight: '700' },
  botonFecha: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: 20, gap: 12 },
  filaKcal: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  kcalComidas: { color: colores.texto, fontSize: 38, fontWeight: '800', flexShrink: 1 },
  kcalObjetivo: { color: colores.textoSecundario, fontSize: 15, fontWeight: '600' },
  quedan: { color: colores.acentoSuave, fontSize: 14, fontWeight: '800' },
  pasado: { color: colores.acento },
  nota: { color: colores.textoSecundario, fontSize: 12 },
  macros: { flexDirection: 'row', gap: 16, marginTop: 4 },
  macro: { flex: 1, gap: 4 },
  nombreMacro: { color: colores.textoSecundario, fontSize: 13 },
  valorMacro: { color: colores.textoSecundario, fontSize: 14 },
  negrita: { color: colores.texto, fontWeight: '800' },
  tarjetaSeccion: {
    backgroundColor: colores.tarjeta,
    borderRadius: radios.grande,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  filaSeccion: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tituloSeccion: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  nombreSeccion: { flex: 1, color: colores.texto, fontSize: 19, fontWeight: '800' },
  kcalSeccion: { color: colores.textoSecundario, fontSize: 14 },
  mas: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copiar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: radios.pill,
    backgroundColor: colores.tarjetaElevada,
  },
  textoCopiar: { color: colores.texto, fontSize: 13, fontWeight: '700' },
  avisoCopia: { position: 'absolute', left: 0, right: 0 },
  vacio: { color: colores.textoSecundario, fontSize: 14, paddingVertical: 12 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colores.borde,
  },
  nombreItem: { color: colores.texto, fontSize: 16, fontWeight: '700' },
  detalleItem: { color: colores.textoSecundario, fontSize: 13 },
  filaDetalle: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  sello: {
    color: colores.oro,
    backgroundColor: colores.oroFondo,
    borderColor: colores.oroBorde,
    borderWidth: 1,
    borderRadius: radios.pill,
    paddingHorizontal: 6,
    fontSize: 11,
    fontWeight: '700',
    overflow: 'hidden',
  },
  kcalItem: { color: colores.texto, fontSize: 16, fontWeight: '800' },
});
