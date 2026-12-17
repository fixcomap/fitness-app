import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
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

import { EvitarTeclado } from '../components/EvitarTeclado';
import { TarjetaAgua } from '../components/agua/TarjetaAgua';
import { TarjetaSugerencias } from '../components/comida/TarjetaSugerencias';
import { AvisoDeshacer } from '../components/coach/AvisoDeshacer';
import { HojaAgregarManual, type AbiertaManual } from '../components/comida/HojaAgregarManual';
import { HojaCalendario } from '../components/comida/HojaCalendario';
import { HojaPorcion } from '../components/comida/HojaPorcion';
import { BuscarAlimentoScreen } from './BuscarAlimentoScreen';
import { MenuAgregar } from '../components/comida/MenuAgregar';
import { TituloPantalla } from '../components/estilo/TituloPantalla';
import { BarraProgreso } from '../components/progreso/Barras';
import { useComidas } from '../estado/Comidas';
import { useDatosDelDia } from '../estado/DatosDelDia';
import { useEntreno } from '../estado/Entreno';
import { useCoachHabilitado } from '../hooks/useCoachHabilitado';
import { useEsperaCierre } from '../hooks/useEsperaCierre';
import { DESHACER_MS } from '../lib/coach/acciones';
import { diasConComidas } from '../lib/comida/calendario';
import {
  copiarComida,
  diaComidas,
  editarPlato,
  etiquetaDia,
  NOMBRE_COMIDA,
  nutrientesRegistro,
  restarDias,
  sacarRegistros,
  type Comida,
  type RegistroComida,
  type SeccionDiario,
  alimentosRecientes,
  textoAgregarA,
} from '../lib/comida/diario';
import { KCAL_MINIMAS_PARA_SUGERIR, macroQueFalta, sugerirPara } from '../lib/comida/sugerencias';
import { mensajeQueComer } from '../lib/coach/queComer';
import {
  agregarIngredienteA,
  esAproximado,
  esPlato,
  gramosPlato,
  tieneIngredientesAproximados,
  type Alimento,
} from '../lib/comida/alimentos';
import { diaAlSoltar, type PuntoToque } from '../lib/comida/gestoDia';
import { detalleCantidad, gramosDe, nutrientesDe, type Cantidad } from '../lib/comida/porciones';
import { kcalEntrenoDelDia } from '../lib/entreno/resumen';
import { formatearNumero } from '../lib/formato';
import { comidasQueFaltan, repartirLoQueQueda, textoDiaPasado, textoPorcion, type PorcionDelDia } from '../lib/comida/reparto';
import { claveDia } from '../lib/pasosManuales';
import { metasNutricion } from '../lib/perfil';
import { armarResumenDia, kcalRestantes, porcentaje, type Meta } from '../lib/resumenDia';
import { letraSistema, numeroGrande } from '../theme/estilo';
import { colores, radios } from '../theme/tema';

// Los macros, como en Inicio: de más claro a más oscuro.
const COLOR_MACRO = { proteinas: '#F2F2F2', carbos: '#BDBDBD', grasas: '#8A8A8A' } as const;

interface ComidaScreenProps {
  onBuscar: (dia: string, comida: Comida) => void;
  onEscanear: (dia: string, comida: Comida) => void;
  onFoto: (dia: string, comida: Comida) => void;
  onVoz: (dia: string, comida: Comida) => void;
  // "Sacale foto a la tabla nutricional", desde "Agregar manual" (Premium).
  onFotoTabla: (dia: string, comida: Comida) => void;
  onPreguntarCoach: (borrador: string) => void; // abre el coach con el mensaje escrito, sin enviarlo
}

// Diario del día: lo comido contra el objetivo (+ la actividad de ese día) y las 5 comidas.
export function ComidaScreen({ onBuscar, onEscanear, onFoto, onVoz, onFotoTabla, onPreguntarCoach }: ComidaScreenProps) {
  const hoy = claveDia(new Date());
  const [dia, setDia] = useState(hoy);
  const [menu, setMenu] = useState<Comida | null>(null);
  const [calendario, setCalendario] = useState(false);
  const [manual, setManual] = useState<AbiertaManual | null>(null);
  // En iOS un modal no abre mientras otro se está cerrando: "Agregar manual" espera a que cierre el menú.
  const [manualPendiente, setManualPendiente] = useState<Comida | null>(null);
  // Lo que está en la hoja: en un plato, con los cambios a sus ingredientes que todavía no se guardaron.
  const [editando, setEditando] = useState<{ registro: RegistroComida; alimento: Alimento; cantidad: Cantidad } | null>(
    null,
  );
  // "+ Agregar ingrediente" desde la hoja: la hoja se cierra, se abre el buscador y vuelve con lo elegido.
  // Uno por vez: el que sigue se abre cuando el anterior terminó de cerrarse ('cambiando'); en iOS, abrir
  // uno mientras el otro baja deja la pantalla en negro (ver esperaCierre.ts).
  const [vista, setVista] = useState<'hoja' | 'cambiando' | 'buscador'>('hoja');
  const espera = useEsperaCierre();
  const pasarA = (siguiente: 'hoja' | 'buscador') => {
    setVista('cambiando');
    espera.despues(() => setVista(siguiente));
  };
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

  const { registros, favoritos, agregar, crearPropio, editar, borrar, corregirValores, reemplazarRegistros } = useComidas();
  // Una sugerencia tocada: la porción, para agregarla a la próxima comida.
  const [sugerida, setSugerida] = useState<{ comida: Comida; alimento: Alimento; cantidad: Cantidad } | null>(null);
  const [hojaSugerida, setHojaSugerida] = useState(false); // al cerrar, sugerida queda (el botón no se vacía)
  const { perfil, config, totalDelDia } = useDatosDelDia();
  const { historial } = useEntreno();
  // La foto con IA es premium, con el mismo desbloqueo de desarrollo que el coach.
  const { habilitado: fotoHabilitada, desbloquearDev, verPlanes } = useCoachHabilitado();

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
  // Hoy: lo que queda repartido entre las comidas que faltan (una guía, no una regla).
  const faltan = dia === hoy ? comidasQueFaltan(delDia.secciones, new Date()) : [];
  const reparto = repartirLoQueQueda(
    { kcal: restantes, proteinas: macros.proteinas.meta - macros.proteinas.actual },
    faltan,
  );
  // Hoy: ideas para el macro que más falta, que entran en lo que queda; van a la próxima comida.
  const falta = dia === hoy ? macroQueFalta(macros, restantes) : null;
  const macroFalta = falta?.macro;
  const sugerencias = useMemo(
    () =>
      macroFalta ? sugerirPara(macroFalta, restantes, { favoritos, recientes: alimentosRecientes(registros) }) : [],
    [macroFalta, restantes, favoritos, registros],
  );
  const proximaComida: Comida = faltan[0] ?? 'snacks';

  return (
    <SafeAreaView style={styles.pantalla} edges={['top']}>
      {/* La tarjeta del agua tiene un campo ("Otra"): que el teclado no lo tape. */}
      <EvitarTeclado
        style={styles.flex}
        onTouchStart={empezarToque}
        onTouchEnd={terminarToque}
        onTouchCancel={() => (inicioToque.current = null)}
      >
        <ScrollView contentContainerStyle={styles.contenido}>
          <View style={styles.encabezado}>
            <TituloPantalla estiloLimpio={styles.titulo}>Comida</TituloPantalla>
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
              <Text style={styles.dia} numberOfLines={1}>
                {etiquetaDia(dia, hoy)}
              </Text>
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
                <Text style={[styles.kcalObjetivo, letraSistema]}> / {formatearNumero(disponible)} kcal</Text>
              </Text>
              {restantes > 0 ? (
                <Text style={styles.quedan}>Te quedan {formatearNumero(restantes)}</Text>
              ) : (
                kcal.comidas > disponible && <Text style={styles.diaPasado}>{textoDiaPasado(dia === hoy)}</Text>
              )}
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

          {/* Agua (se puede apagar desde Perfil) */}
          {config.registrarAgua && <TarjetaAgua dia={dia} />}

          {delDia.secciones.map((s) => (
            <Seccion
              key={s.comida}
              seccion={s}
              desplegada={desplegadas[s.comida] ?? s.registros.length > 0}
              onAlternar={() => setDesplegadas((d) => ({ ...d, [s.comida]: !(d[s.comida] ?? s.registros.length > 0) }))}
              onAgregar={() => setMenu(s.comida)}
              sugerencia={s.comida === 'snacks' ? undefined : reparto[s.comida]}
              // Sólo mirando un día anterior y si hay algo para copiar.
              onCopiarAHoy={dia < hoy && s.registros.length > 0 ? () => copiarAHoy(s.comida) : null}
              onTocar={(r) => {
                setVista('hoja');
                setEditando({ registro: r, alimento: r.alimento, cantidad: r.cantidad });
              }}
            />
          ))}

          {falta && sugerencias.length > 0 && (
            <TarjetaSugerencias
              macro={falta.macro}
              falta={falta.falta}
              sugerencias={sugerencias}
              comida={proximaComida}
              onElegir={(sug) => {
                setHojaSugerida(true);
                setSugerida({ comida: proximaComida, alimento: sug.alimento, cantidad: sug.cantidad });
              }}
            />
          )}

          {/* Hoy, si queda algo y el coach está habilitado: preguntarle qué comer (el mensaje no se envía solo). */}
          {dia === hoy && restantes >= KCAL_MINIMAS_PARA_SUGERIR && fotoHabilitada && (
            <Pressable
              onPress={() =>
                onPreguntarCoach(
                  mensajeQueComer({
                    kcal: restantes,
                    proteinas: macros.proteinas.meta - macros.proteinas.actual,
                    comida: faltan[0] ?? null,
                  }),
                )
              }
              style={({ pressed }) => [styles.preguntarCoach, pressed && styles.presionado]}
              accessibilityRole="button"
              accessibilityHint="Abre el coach con la pregunta escrita, para que la mandes"
            >
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={colores.texto} />
              <Text style={styles.textoPreguntarCoach}>Preguntale al coach qué comer con lo que queda</Text>
            </Pressable>
          )}
        </ScrollView>
      </EvitarTeclado>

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
        marcados={conComidas}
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
        onVoz={(c) => onVoz(dia, c)}
        onManual={(c) => (Platform.OS === 'ios' ? setManualPendiente(c) : setManual({ comida: c }))}
        fotoHabilitada={fotoHabilitada}
        onDesbloquearDev={desbloquearDev}
        onVerPlanes={verPlanes}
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
        onFotoTabla={
          fotoHabilitada
            ? (c) => {
                setManual(null);
                onFotoTabla(dia, c);
              }
            : undefined
        }
        onCerrar={() => setManual(null)}
      />

      <HojaPorcion
        abierta={hojaSugerida ? sugerida : null}
        textoBoton={textoAgregarA(sugerida?.comida ?? 'snacks')}
        onConfirmar={(alimento, cantidad) => {
          if (sugerida) agregar(hoy, sugerida.comida, alimento, cantidad);
          setHojaSugerida(false);
        }}
        onCerrar={() => setHojaSugerida(false)}
      />

      <HojaPorcion
        abierta={
          editando && vista === 'hoja'
            ? { alimento: editando.alimento, cantidad: editando.cantidad, guardado: editando.registro.alimento }
            : null
        }
        textoBoton="Guardar cambios"
        onConfirmar={(alimento, cantidad) => {
          if (!editando) return;
          // Un plato guarda sus ingredientes (y pesa lo que suman); lo demás, la cantidad.
          if (esPlato(alimento)) reemplazarRegistros(editarPlato(registros, editando.registro.id, alimento.ingredientes));
          else editar(editando.registro.id, { cantidad });
          setEditando(null);
        }}
        onBorrar={() => {
          if (editando) borrar(editando.registro.id);
          setEditando(null);
        }}
        // Se corrige en todo el diario al toque; la hoja sigue abierta con los valores nuevos.
        onCorregirValores={(alimentoId, valores) => corregirValores(alimentoId, valores)}
        onAgregarIngrediente={(plato, cantidad) => {
          if (!editando) return;
          setEditando({ ...editando, alimento: plato, cantidad });
          pasarA('buscador');
        }}
        onCerrar={() => setEditando(null)}
        onCerrada={espera.cerrado}
      />

      <Modal
        visible={editando !== null && vista === 'buscador'}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => pasarA('hoja')}
        onDismiss={espera.cerrado}
      >
        {/* También mientras baja ('cambiando'), para que no se vacíe. */}
        {editando && vista !== 'hoja' && (
          <BuscarAlimentoScreen
            dia={editando.registro.dia}
            comida={editando.registro.comida}
            onVolver={() => pasarA('hoja')}
            onCrear={() => undefined} // al elegir un ingrediente, lo que falta se carga a mano
            ingrediente={{
              plato: editando.alimento.nombre,
              onElegir: (alimento, cantidad) =>
                setEditando((e) => {
                  if (!e || !esPlato(e.alimento)) return e;
                  const plato = agregarIngredienteA(e.alimento, alimento, gramosDe(alimento, cantidad));
                  return { ...e, alimento: plato, cantidad: { modo: 'gramos', gramos: gramosPlato(plato.ingredientes) } };
                }),
            }}
          />
        )}
      </Modal>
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
  sugerencia,
}: {
  seccion: SeccionDiario;
  sugerencia?: PorcionDelDia; // lo que le toca de lo que queda (solo hoy y si todavía falta)
  desplegada: boolean;
  onAlternar: () => void;
  onAgregar: () => void;
  onCopiarAHoy: (() => void) | null;
  onTocar: (r: RegistroComida) => void;
}) {
  const nombre = NOMBRE_COMIDA[seccion.comida];
  // Los platos desplegados (para ver sus ingredientes).
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set());
  const alternarPlato = (id: string) =>
    setAbiertos((a) => {
      const nuevos = new Set(a);
      if (!nuevos.delete(id)) nuevos.add(id);
      return nuevos;
    });
  return (
    <View style={styles.tarjetaSeccion}>
      <View style={styles.filaSeccion}>
        <Pressable
          onPress={onAlternar}
          style={styles.tituloSeccion}
          accessibilityRole="button"
          accessibilityState={{ expanded: desplegada }}
          accessibilityLabel={
            sugerencia
              ? `${nombre}, sugerido ${textoPorcion(sugerencia).replace('≈ ', 'unas ')}`
              : `${nombre}, ${seccion.totales.kcal} kcal`
          }
        >
          <Ionicons name={desplegada ? 'chevron-down' : 'chevron-forward'} size={18} color={colores.textoSecundario} />
          <Text style={styles.nombreSeccion}>{nombre}</Text>
          {sugerencia ? (
            <Text style={styles.sugerencia}>{textoPorcion(sugerencia)}</Text>
          ) : (
            <Text style={styles.kcalSeccion}>{formatearNumero(seccion.totales.kcal)} kcal</Text>
          )}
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
          seccion.registros.map((r) => {
            const plato = esPlato(r.alimento) ? r.alimento : null;
            const abierto = plato !== null && abiertos.has(r.id);
            return (
              <View key={r.id}>
                <Pressable
                  onPress={() => onTocar(r)}
                  style={({ pressed }) => [styles.item, pressed && styles.presionado]}
                  accessibilityRole="button"
                  accessibilityHint="Editar la cantidad o borrar"
                >
                  {plato && (
                    // ▸ / ▾: ver los ingredientes del plato (para editarlos, se toca la fila).
                    <Pressable
                      onPress={() => alternarPlato(r.id)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: abierto }}
                      accessibilityLabel={`${abierto ? 'Ocultar' : 'Ver'} los ingredientes de ${r.alimento.nombre}`}
                    >
                      <Ionicons
                        name={abierto ? 'chevron-down' : 'chevron-forward'}
                        size={16}
                        color={colores.textoSecundario}
                      />
                    </Pressable>
                  )}
                  <View style={styles.flex}>
                    <Text style={styles.nombreItem} numberOfLines={1}>
                      {r.alimento.nombre}
                    </Text>
                    <View style={styles.filaDetalle}>
                      <Text style={styles.detalleItem}>{detalleCantidad(r.alimento, r.cantidad)}</Text>
                      {/* Un plato es aproximado si alguno de sus ingredientes lo es. */}
                      {(esAproximado(r.alimento) || tieneIngredientesAproximados(r.alimento)) && (
                        <Text style={styles.sello} accessibilityLabel="Valores aproximados">
                          aproximado
                        </Text>
                      )}
                    </View>
                  </View>
                  <Text style={styles.kcalItem}>{formatearNumero(nutrientesRegistro(r).kcal)}</Text>
                </Pressable>
                {abierto &&
                  plato.ingredientes.map((i, j) => (
                    <View key={`${i.alimento.id}-${j}`} style={styles.ingrediente}>
                      <View style={styles.flex}>
                        <Text style={styles.nombreIngrediente} numberOfLines={1}>
                          {i.alimento.nombre}
                        </Text>
                        <View style={styles.filaDetalle}>
                          <Text style={styles.detalleItem}>{formatearNumero(Math.round(i.gramos))} g</Text>
                          {esAproximado(i.alimento) && (
                            <Text style={styles.sello} accessibilityLabel="Valores aproximados">
                              aproximado
                            </Text>
                          )}
                        </View>
                      </View>
                      <Text style={styles.kcalIngrediente}>{formatearNumero(nutrientesDe(i.alimento, i.gramos).kcal)}</Text>
                    </View>
                  ))}
              </View>
            );
          })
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
  navegacion: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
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
  kcalComidas: numeroGrande({ color: colores.texto, fontSize: 38, fontWeight: '800', flexShrink: 1 }, 1.3),
  kcalObjetivo: { color: colores.textoSecundario, fontSize: 15, fontWeight: '600' },
  quedan: { color: colores.acentoSuave, fontSize: 14, fontWeight: '800' },
  diaPasado: { color: colores.textoSecundario, fontSize: 13, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  sugerencia: { color: colores.textoSecundario, fontSize: 13, fontWeight: '600' },
  preguntarCoach: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: radios.pill,
    borderWidth: 1,
    borderColor: colores.tarjetaElevada,
  },
  textoPreguntarCoach: { color: colores.texto, fontSize: 14, fontWeight: '700', flexShrink: 1 },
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
  ingrediente: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, paddingLeft: 28 },
  nombreIngrediente: { color: colores.textoSecundario, fontSize: 14, fontWeight: '600' },
  kcalIngrediente: { color: colores.textoSecundario, fontSize: 14, fontWeight: '700' },
});
