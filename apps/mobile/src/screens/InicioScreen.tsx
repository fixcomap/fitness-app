import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvisoFuenteActividad } from '../components/actividad/AvisoFuenteActividad';
import { AvisoSinPasos } from '../components/actividad/AvisoSinPasos';
import { HojaPasosManuales } from '../components/inicio/HojaPasosManuales';
import { TarjetaCoach } from '../components/inicio/TarjetaCoach';
import { TarjetaAguaChica } from '../components/inicio/TarjetaAguaChica';
import { TarjetaPeso } from '../components/inicio/TarjetaPeso';
import { TarjetaTuSemana } from '../components/inicio/TarjetaTuSemana';
import { useResumenSemana } from '../hooks/useResumenSemana';
import { esLunes, semanaConDatos } from '../lib/analisis/semana';
import { useCoachHabilitado } from '../hooks/useCoachHabilitado';
import { useConsejoDelDia } from '../hooks/useConsejoDelDia';
import type { DestinoConsejo } from '../lib/coach/consejo';
import { TituloPantalla } from '../components/estilo/TituloPantalla';
import { AnilloProgreso } from '../components/progreso/AnilloProgreso';
import { BarraProgreso, BarraSegmentada } from '../components/progreso/Barras';
import { formatearFechaCorta, formatearNumero, inicial } from '../lib/formato';
import { useComidas } from '../estado/Comidas';
import { useDatosDelDia } from '../estado/DatosDelDia';
import { useEntreno } from '../estado/Entreno';
import { usePeso } from '../estado/Peso';
import { diaComidas } from '../lib/comida/diario';
import { kcalEntrenoDelDia } from '../lib/entreno/resumen';
import { entrenoDeHoy as elegirEntrenoDeHoy, rutinaDelDia } from '../lib/entreno/rutinas';
import { claveDia } from '../lib/pasosManuales';
import { metasNutricion, nombreSaludo } from '../lib/perfil';
import { resumenPeso } from '../lib/peso';
import {
  armarResumenDia,
  kcalRestantes,
  pasosTotales,
  porcentaje,
  porcentajeKcal,
  type EntrenoDeHoy,
  type Meta,
} from '../lib/resumenDia';
import { letraSistema, numeroGrande } from '../theme/estilo';
import { colores } from '../theme/tema';

// Consejo de ejemplo hasta que el coach genere los suyos.
// El que se ve borroso sin premium.
const CONSEJO_EJEMPLO = 'Ayer te faltaron 40 g de proteína. Sumá un yogur griego en la merienda y llegás.';

// En el diseño cada macro tiene su gris: de más claro a más oscuro.
const COLOR_MACRO = { proteinas: '#F2F2F2', carbos: '#BDBDBD', grasas: '#8A8A8A' } as const;

interface InicioScreenProps {
  onEmpezarEntreno: (entreno: EntrenoDeHoy) => void; // la rutina del día, la sesión armada o la que está en curso
  onArmarSesion: () => void; // lleva a Entreno para elegir ejercicios
  onAbrirCoach: () => void;
  onAbrirPerfil: () => void;
  onAbrirPeso: () => void;
  onAbrirTuSemana: () => void;
  onIrA: (destino: DestinoConsejo) => void; // a donde lleva el consejo del día
}

export function InicioScreen({
  onEmpezarEntreno,
  onArmarSesion,
  onAbrirCoach,
  onAbrirPerfil,
  onAbrirPeso,
  onAbrirTuSemana,
  onIrA,
}: InicioScreenProps) {
  const hoy = new Date();
  const { habilitado: coachHabilitado } = useCoachHabilitado();
  const { consejo } = useConsejoDelDia(coachHabilitado);
  const {
    perfil,
    config,
    cargasDeHoy,
    totalesDeHoy,
    agregarCarga,
    borrar,
    fuente,
    estadoFuente,
    pedirPermiso,
    pasosSensorHoy,
    refrescarPasos,
    minutos,
    cambiar,
  } = useDatosDelDia();
  // Los lunes: la semana que terminó, hasta que se cierre (vuelve el lunes siguiente).
  const { actual: semana } = useResumenSemana(hoy);
  const verSemana = esLunes(hoy) && config.resumenCerrado !== semana.desde && semanaConDatos(semana);
  const [hojaAbierta, setHojaAbierta] = useState(false);

  // Al volver a esta pestaña, pedimos los pasos actualizados.
  useFocusEffect(refrescarPasos);

  const { ejerciciosArmados, enCurso, historial, rutinas } = useEntreno();
  const { registros } = useComidas();
  const { pesos } = usePeso();
  const peso = useMemo(() => resumenPeso(pesos, claveDia(new Date())), [pesos]);
  const entrenoDeHoy = useMemo(
    () => elegirEntrenoDeHoy(enCurso, rutinaDelDia(rutinas, new Date()), ejerciciosArmados),
    [enCurso, rutinas, ejerciciosArmados],
  );

  // Pasos y minutos del sensor + cargados a mano; las kcal de actividad salen de
  // esos pasos y de los entrenamientos terminados hoy; lo comido, del diario de comidas.
  const resumen = useMemo(
    () =>
      armarResumenDia({
        metaPasos: config.metaPasos,
        pasosAutomaticos: pasosSensorHoy,
        pasosManuales: totalesDeHoy.pasos,
        minutos,
        perfil,
        kcalEntreno: kcalEntrenoDelDia(historial, claveDia(new Date())),
        entreno: entrenoDeHoy,
        metas: metasNutricion(perfil),
        comido: diaComidas(registros, claveDia(new Date())).totales,
      }),
    [config.metaPasos, pasosSensorHoy, totalesDeHoy, minutos, perfil, historial, entrenoDeHoy, registros],
  );
  const { kcal, macros, pasos, minutosActivos, entreno } = resumen;
  const totalPasos = pasosTotales(pasos);

  return (
    <SafeAreaView style={styles.pantalla} edges={['top']}>
      <ScrollView contentContainerStyle={styles.contenido}>
        {/* Saludo */}
        <View style={styles.saludo}>
          <View style={styles.flex}>
            <Text style={styles.fecha}>{formatearFechaCorta(hoy)}</Text>
            {/* Arriba está la fecha: los cuernos pueden subir hasta casi el borde. */}
            <TituloPantalla estiloLimpio={styles.hola} tamano={50} subirCuernos={24}>{`Hola, ${nombreSaludo(perfil.nombre)}`}</TituloPantalla>
          </View>
          <Pressable
            onPress={onAbrirPerfil}
            hitSlop={8}
            style={({ pressed }) => [styles.avatar, pressed && styles.presionado]}
            accessibilityRole="button"
            accessibilityLabel={`Perfil de ${perfil.nombre}`}
          >
            <Text style={styles.inicial}>{inicial(perfil.nombre)}</Text>
          </Pressable>
        </View>

        {/* Calorías y macros */}
        <View style={[styles.tarjeta, styles.tarjetaKcal]}>
          <View style={styles.centrado}>
            <AnilloProgreso porcentaje={porcentajeKcal(kcal)} tamano={146} grosor={12} textura={{ semilla: 'kcal', colorFondo: colores.tarjeta }}>
              <Text style={styles.kcalNumero}>{formatearNumero(kcalRestantes(kcal))}</Text>
              <Text style={styles.kcalTexto}>kcal restantes</Text>
            </AnilloProgreso>
          </View>

          <View style={styles.cuenta}>
            <Termino valor={kcal.objetivo} etiqueta="Objetivo" />
            <Text style={styles.operador}>+</Text>
            <Termino valor={kcal.actividad} etiqueta="Actividad" destacado alineacion="center" />
            <Text style={styles.operador}>−</Text>
            <Termino valor={kcal.comidas} etiqueta="Comiste" alineacion="flex-end" />
          </View>

          <View style={styles.separador} />

          <View style={styles.macros}>
            <Macro nombre="Proteínas" valor={macros.proteinas} color={COLOR_MACRO.proteinas} />
            <Macro nombre="Carbos" valor={macros.carbos} color={COLOR_MACRO.carbos} />
            <Macro nombre="Grasas" valor={macros.grasas} color={COLOR_MACRO.grasas} />
          </View>
        </View>

        {/* Pasos y minutos activos */}
        <View style={styles.filaTarjetas}>
          <Pressable
            onPress={() => setHojaAbierta(true)}
            style={({ pressed }) => [styles.tarjeta, styles.tarjetaChica, pressed && styles.tarjetaPresionada]}
            accessibilityRole="button"
            accessibilityHint="Cargar pasos caminados sin el celu"
          >
            <Text style={styles.etiqueta}>Pasos</Text>
            <ValorSobreMeta valor={totalPasos} meta={formatearNumero(pasos.meta)} />
            <BarraSegmentada porcentaje={porcentaje(totalPasos, pasos.meta)} />
            <Text style={styles.etiqueta}>hoy</Text>
            {pasos.manuales > 0 && (
              <Text style={styles.manuales}>incluye {formatearNumero(pasos.manuales)} cargados a mano</Text>
            )}
          </Pressable>
          <View style={[styles.tarjeta, styles.tarjetaChica]}>
            <Text style={styles.etiqueta}>Minutos activos</Text>
            <ValorSobreMeta valor={minutosActivos.semana} meta={`${minutosActivos.metaSemana} min`} />
            <BarraProgreso porcentaje={porcentaje(minutosActivos.semana, minutosActivos.metaSemana)} />
            <Text style={styles.etiqueta}>hoy: {minutosActivos.hoy} min</Text>
          </View>
        </View>

        {verSemana && (
          <TarjetaTuSemana
            resumen={semana}
            onAbrir={onAbrirTuSemana}
            onCerrar={() => cambiar({ resumenCerrado: semana.desde })}
          />
        )}

        {/* Peso (se puede ocultar desde Perfil) */}
        {config.mostrarPesoEnInicio && (
          <TarjetaPeso tendencia={peso.tendencia} cambioSemana={peso.cambioSemana} onPress={onAbrirPeso} />
        )}

        {/* Agua (se puede apagar desde Perfil) */}
        {config.registrarAgua && <TarjetaAguaChica onAbrir={() => onIrA('comida')} />}

        {/* Permiso del podómetro o aviso de Android */}
        <AvisoFuenteActividad
          estado={estadoFuente}
          fuente={fuente.nombre}
          onPermitir={pedirPermiso}
          onAbrirAjustes={fuente.abrirAjustes}
        />
        <AvisoSinPasos />

        {/* Entreno de hoy: la sesión en curso, la rutina del día o la armada; si no hay, invitación a armarla */}
        <View style={styles.entreno}>
          <View style={styles.flex}>
            <Text style={styles.entrenoEtiqueta}>
              {entreno
                ? `Entreno de hoy · ${entreno.ejercicios} ${entreno.ejercicios === 1 ? 'ejercicio' : 'ejercicios'}`
                : 'Entreno de hoy'}
            </Text>
            <Text style={styles.entrenoNombre}>{entreno ? entreno.nombre : 'Armá tu sesión'}</Text>
          </View>
          <Pressable
            onPress={entreno ? () => onEmpezarEntreno(entreno) : onArmarSesion}
            style={({ pressed }) => [styles.botonEmpezar, pressed && styles.presionado]}
            accessibilityRole="button"
          >
            <Text style={styles.textoEmpezar}>{entreno ? (entreno.enCurso ? 'Seguir' : 'Empezar') : 'Armar'}</Text>
            <Ionicons name={entreno ? 'play' : 'add'} size={14} color={colores.textoSobreAcento} />
          </Pressable>
        </View>

        {/* Coach */}
        <TarjetaCoach
          habilitado={coachHabilitado}
          consejo={consejo}
          consejoBloqueado={CONSEJO_EJEMPLO}
          onHablar={onAbrirCoach}
          onIrA={onIrA}
          // TODO(RevenueCat): abrir la compra de la prueba gratis. Por ahora lleva al coach (ahí se ve el premium).
          onProbarGratis={onAbrirCoach}
        />
      </ScrollView>

      <HojaPasosManuales
        visible={hojaAbierta}
        onCerrar={() => setHojaAbierta(false)}
        perfil={perfil}
        cargasDeHoy={cargasDeHoy}
        onAgregar={agregarCarga}
        conPodometro={estadoFuente === 'activa'}
        onBorrar={borrar}
        metaPasos={config.metaPasos}
        onAbrirPerfil={onAbrirPerfil}
      />
    </SafeAreaView>
  );
}

function Termino({
  valor,
  etiqueta,
  destacado = false,
  alineacion = 'flex-start',
}: {
  valor: number;
  etiqueta: string;
  destacado?: boolean;
  alineacion?: 'flex-start' | 'center' | 'flex-end';
}) {
  return (
    <View style={{ alignItems: alineacion }}>
      <Text style={[styles.terminoValor, destacado && styles.textoAcento]}>{formatearNumero(valor)}</Text>
      <Text style={styles.terminoEtiqueta}>{etiqueta}</Text>
    </View>
  );
}

function Macro({ nombre, valor, color }: { nombre: string; valor: Meta; color: string }) {
  return (
    <View style={styles.macro}>
      <Text style={styles.etiqueta}>{nombre}</Text>
      <Text style={styles.macroValor}>
        <Text style={styles.negrita}>{formatearNumero(valor.actual)}</Text> / {formatearNumero(valor.meta)} g
      </Text>
      <BarraProgreso porcentaje={porcentaje(valor.actual, valor.meta)} color={color} />
    </View>
  );
}

function ValorSobreMeta({ valor, meta }: { valor: number; meta: string }) {
  return (
    <Text style={styles.valorGrande}>
      {formatearNumero(valor)}
      <Text style={[styles.valorMeta, letraSistema]}> / {meta}</Text>
    </Text>
  );
}

const RADIO_TARJETA = 26;

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  contenido: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24, gap: 10 },
  flex: { flex: 1 },
  centrado: { alignItems: 'center' },
  negrita: { fontWeight: '800' },
  presionado: { opacity: 0.85 },
  textoAcento: { color: colores.acento },

  saludo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  fecha: { color: colores.textoSecundario, fontSize: 13 },
  hola: { color: colores.texto, fontSize: 27, fontWeight: '800', letterSpacing: -0.5 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colores.tarjetaElevada,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inicial: { color: colores.texto, fontSize: 15, fontWeight: '800' },

  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: RADIO_TARJETA },
  tarjetaKcal: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 16 },
  kcalNumero: numeroGrande({ color: colores.texto, fontSize: 36, fontWeight: '800', letterSpacing: -1 }),
  kcalTexto: { color: colores.textoSecundario, fontSize: 12 },

  cuenta: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 18 },
  operador: { color: colores.textoSecundario, fontSize: 18, fontWeight: '600', marginTop: 2 },
  terminoValor: { color: colores.texto, fontSize: 19, fontWeight: '800' },
  terminoEtiqueta: { color: colores.textoSecundario, fontSize: 11, marginTop: 2 },

  separador: { height: StyleSheet.hairlineWidth, backgroundColor: '#3A3A3A', marginVertical: 14 },

  macros: { flexDirection: 'row', gap: 14 },
  macro: { flex: 1, gap: 6 },
  macroValor: { color: colores.texto, fontSize: 13 },
  etiqueta: { color: colores.textoSecundario, fontSize: 12 },

  filaTarjetas: { flexDirection: 'row', gap: 10 },
  tarjetaChica: { flex: 1, paddingHorizontal: 16, paddingVertical: 16, gap: 10 },
  tarjetaPresionada: { backgroundColor: colores.tarjetaElevada },
  manuales: { color: colores.textoSecundario, fontSize: 11, marginTop: -6 },
  valorGrande: numeroGrande({ color: colores.texto, fontSize: 27, fontWeight: '800', letterSpacing: -0.5 }),
  valorMeta: { color: colores.textoSecundario, fontSize: 12, fontWeight: '400', letterSpacing: 0 },

  entreno: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colores.acento,
    borderRadius: RADIO_TARJETA,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  entrenoEtiqueta: { color: colores.texto, fontSize: 12, fontWeight: '700' },
  entrenoNombre: { color: colores.texto, fontSize: 19, fontWeight: '800', lineHeight: 23, marginTop: 2 },
  botonEmpezar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colores.texto,
    borderRadius: 999,
    paddingHorizontal: 18,
    height: 44,
  },
  textoEmpezar: { color: colores.textoSobreAcento, fontSize: 15, fontWeight: '800' },
});
