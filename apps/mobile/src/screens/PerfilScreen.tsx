import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CampoLugar, CampoNivel, CamposDatos, CamposObjetivos } from '../components/perfil/CamposPerfil';
import { KcalObjetivo } from '../components/perfil/KcalObjetivo';
import { MetaAdaptativa } from '../components/perfil/MetaAdaptativa';
import { MetaAgua } from '../components/perfil/MetaAgua';
import { MetaPasos } from '../components/perfil/MetaPasos';
import { RecordatorioPeso } from '../components/perfil/RecordatorioPeso';
import { ResumenMetas } from '../components/perfil/ResumenMetas';
import { buscarEjercicioPorId } from '../data/ejercicios';
import { useMetaAdaptativa } from '../hooks/useMetaAdaptativa';
import { programarRecordatorioResumen } from '../lib/avisoResumen';
import { useAgua } from '../estado/Agua';
import { useCuenta } from '../estado/Cuenta';
import { useDatosDelDia } from '../estado/DatosDelDia';
import { usePerfil, usePerfilActual } from '../estado/Perfil';
import { usePeso } from '../estado/Peso';
import { useReiniciarApp } from '../estado/Reinicio';
import { CREDITOS, FUENTES_DATOS } from '../lib/acercaDe';
import { crearClienteApi } from '../lib/api';
import {
  borrarTodoEnCelu,
  guardarAgua,
  guardarDiarioComidas,
  guardarDiasActividadFalsos,
  guardarHistorial,
  guardarHistorialEntreno,
  guardarMediciones,
  guardarPesos,
  guardarVideosReportados,
  leerAgua,
  leerDiarioComidas,
  leerDiasActividadFalsos,
  leerHistorial,
  leerHistorialEntreno,
  leerIdDispositivo,
  leerMediciones,
  leerPesos,
  leerVideosReportados,
} from '../lib/almacenamiento';
import { DIAS_FALSOS, generarDatosFalsos, quitarDatosFalsos, sumarDatosFalsos, type DatosApp } from '../lib/datosFalsos';
import { cancelarTodosLosAvisos } from '../lib/avisos';
import { borrarMisDatos, mensajeErrorBorrado } from '../lib/borrarDatos';
import { formatearFechaCorta, formatearNumero, inicial } from '../lib/formato';
import {
  borradorDe,
  erroresPerfil,
  kcalRecomendadas,
  metasNutricion,
  perfilDeBienvenidaRepetida,
  perfilDesdeBorrador,
  type BorradorPerfil,
  type PerfilUsuario,
} from '../lib/perfil';
import { tendenciaPeso, textoKg } from '../lib/peso';
import { AVISO_SALUD_NO_DISPONIBLE, AYUDA_PESO_APPLE_SALUD, TITULO_PESO_APPLE_SALUD } from '../lib/salud/pesoSalud';
import { quitarReporte, reportesRecientes, type VideoReportado } from '../lib/videosReportados';
import { OnboardingScreen } from './OnboardingScreen';
import { colores, espacios, radios } from '../theme/tema';

const URL_FIXCOMAP = 'https://fixcomap.com';
const VERSION = Constants.expoConfig?.version ?? '';

// Perfil: datos personales, metas, videos reportados, suscripción y pie.
export function PerfilScreen({
  onVolver,
  onAbrirPeso,
  onAbrirEntrar,
}: {
  onVolver: () => void;
  onAbrirPeso: () => void;
  onAbrirEntrar: () => void;
}) {
  const insets = useSafeAreaInsets();
  const perfil = usePerfilActual();
  const { guardar } = usePerfil();
  const {
    config,
    cambiarMetaPasos,
    cambiarMostrarPesoEnInicio,
    cambiarRecordatorioPeso,
    cambiarRegistrarAgua,
    cambiarMetaAgua,
    cambiar,
  } = useDatosDelDia();
  const { objetivoPorPeso } = useAgua();
  const metaAdaptativa = useMetaAdaptativa();
  const metas = useMemo(() => metasNutricion(perfil), [perfil]);
  // Solo en desarrollo: el onboarding de nuevo, encima de la app (no se desmonta nada ni se borran datos).
  const [bienvenida, setBienvenida] = useState(false);

  return (
    <KeyboardAvoidingView
      style={[styles.pantalla, { paddingTop: insets.top }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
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
          Perfil
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + espacios.l }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.identidad}>
          <View style={styles.avatar}>
            <Text style={styles.inicial}>{inicial(perfil.nombre)}</Text>
          </View>
          <Text style={styles.nombre}>{perfil.nombre}</Text>
        </View>

        <Seccion titulo="Tu cuenta">
          <TarjetaCuenta onAbrirEntrar={onAbrirEntrar} />
        </Seccion>

        <Seccion titulo="Datos personales">
          {/* key: si se guarda, el formulario arranca de nuevo con lo guardado */}
          <FormularioPerfil key={JSON.stringify(borradorDe(perfil))} perfil={perfil} onGuardar={guardar} />
        </Seccion>

        <Seccion titulo="Peso">
          <FilaPeso onPress={onAbrirPeso} />
          <View style={[styles.tarjeta, styles.filaEnlace]}>
            <View style={styles.flex}>
              <Text style={styles.textoEnlace}>Mostrar el peso en Inicio</Text>
              <Text style={styles.ayuda}>Si preferís no verlo todos los días, apagalo: lo seguís teniendo acá.</Text>
            </View>
            <Switch
              value={config.mostrarPesoEnInicio}
              onValueChange={cambiarMostrarPesoEnInicio}
              trackColor={{ false: colores.tarjetaElevada, true: colores.acento }}
              accessibilityLabel="Mostrar el peso en Inicio"
            />
          </View>
          <View style={[styles.tarjeta, styles.filaEnlace]}>
            <View style={styles.flex}>
              <Text style={styles.textoEnlace}>Peso en Tu semana</Text>
              <Text style={styles.ayuda}>
                El cambio de la tendencia y lo que sale de ella en el resumen semanal. Apagado, no se muestra.
              </Text>
            </View>
            <Switch
              value={config.pesoEnResumen}
              onValueChange={(pesoEnResumen) => cambiar({ pesoEnResumen })}
              trackColor={{ false: colores.tarjetaElevada, true: colores.acento }}
              accessibilityLabel="Peso en Tu semana"
            />
          </View>
          <View style={styles.tarjeta}>
            <RecordatorioPeso recordatorio={config.recordatorioPeso} onCambiar={cambiarRecordatorioPeso} />
          </View>
          <PesoAppleSalud />
        </Seccion>

        <Seccion titulo="Agua">
          <View style={[styles.tarjeta, styles.filaEnlace]}>
            <View style={styles.flex}>
              <Text style={styles.textoEnlace}>Registrar el agua</Text>
              <Text style={styles.ayuda}>
                Si no tenés ganas de anotarla, apagalo: se ocultan las tarjetas de agua y lo anotado queda guardado.
              </Text>
            </View>
            <Switch
              value={config.registrarAgua}
              onValueChange={cambiarRegistrarAgua}
              trackColor={{ false: colores.tarjetaElevada, true: colores.acento }}
              accessibilityLabel="Registrar el agua"
            />
          </View>
        </Seccion>

        <Seccion titulo="Metas">
          <ResumenMetas metas={metas} />
          <View style={styles.tarjeta}>
            <KcalObjetivo
              recomendadas={kcalRecomendadas(perfil)}
              personalizadas={perfil.kcalPersonalizadas}
              sexo={perfil.sexo}
              onCambiar={(kcalPersonalizadas) => guardar({ ...perfil, kcalPersonalizadas })}
            />
          </View>
          <View style={styles.tarjeta}>
            <MetaAdaptativa estado={metaAdaptativa} onCambiarActiva={(activa) => cambiar({ metaAdaptativa: activa })} />
          </View>
          <View style={styles.tarjeta}>
            <MetaPasos meta={config.metaPasos} onCambiar={cambiarMetaPasos} />
          </View>
          {/* Con el agua apagada no hay nada que medir contra la meta: se oculta (y queda guardada). */}
          {config.registrarAgua && (
            <View style={styles.tarjeta}>
              <MetaAgua porPeso={objetivoPorPeso} manual={config.metaAguaMl} onCambiar={cambiarMetaAgua} />
            </View>
          )}
          <View style={styles.tarjeta}>
            <RecordatorioPeso
              recordatorio={config.recordatorioResumen}
              onCambiar={(recordatorioResumen) => cambiar({ recordatorioResumen })}
              titulo="Aviso de Tu semana"
              ayudaApagado="Los lunes, un aviso cuando el resumen de la semana está listo."
              programar={programarRecordatorioResumen}
              conDias={false}
            />
          </View>
        </Seccion>

        <Seccion titulo="Videos reportados">
          <VideosReportados />
        </Seccion>

        <Seccion titulo="Suscripción">
          <View style={[styles.tarjeta, styles.filaPlan]}>
            <Text style={styles.textoPlan}>
              Plan: <Text style={styles.negrita}>{perfil.esPremium ? 'Premium' : 'Gratis'}</Text>
            </Text>
            {!perfil.esPremium && (
              // Todavía sin funcionalidad.
              <Pressable style={styles.botonProbar} accessibilityRole="button">
                <Text style={styles.textoProbar}>Probar 7 días gratis</Text>
              </Pressable>
            )}
          </View>
        </Seccion>

        <Seccion titulo="Tus datos">
          <BorrarMisDatos />
        </Seccion>

        <Seccion titulo="Acerca de">
          <AcercaDe />
        </Seccion>

        {__DEV__ && (
          <Seccion titulo="Desarrollo">
            <Pressable
              onPress={() => setBienvenida(true)}
              style={({ pressed }) => [styles.botonDesarrollo, pressed && styles.presionado]}
              accessibilityRole="button"
            >
              <Text style={styles.textoGuardar}>Repetir bienvenida</Text>
            </Pressable>
            <Text style={styles.ayuda}>
              Muestra el onboarding de nuevo. Si lo terminás, guarda lo que contestes (conserva las kcal personalizadas
              y el plan); Cancelar no cambia nada. Comidas, rutinas y entrenos no se tocan.
            </Text>
            <DatosFalsos perfil={perfil} />
          </Seccion>
        )}

        <View style={styles.pie}>
          <Text style={styles.textoPie}>Fitness app v{VERSION}</Text>
          <Pressable onPress={() => Linking.openURL(URL_FIXCOMAP)} hitSlop={8} accessibilityRole="link">
            <Text style={styles.textoPie}>Hecho por Fixcomap</Text>
          </Pressable>
        </View>
      </ScrollView>

      {__DEV__ && (
        <Modal
          visible={bienvenida}
          animationType="slide"
          presentationStyle="fullScreen"
          onRequestClose={() => setBienvenida(false)}
        >
          <OnboardingScreen
            onCancelar={() => setBienvenida(false)}
            onListo={(nuevo) => {
              guardar(perfilDeBienvenidaRepetida(nuevo, perfil));
              setBienvenida(false);
            }}
          />
        </Modal>
      )}
    </KeyboardAvoidingView>
  );
}

// Sin sesión: para qué sirve la cuenta y el botón para entrar. Con sesión: el email.
function TarjetaCuenta({ onAbrirEntrar }: { onAbrirEntrar: () => void }) {
  const { lista, sesion } = useCuenta();
  if (!lista) return null;
  if (sesion) {
    return (
      <View style={[styles.tarjeta, styles.filaEnlace]}>
        <Ionicons name="person-circle-outline" size={28} color={colores.texto} />
        <View style={styles.flex}>
          <Text style={styles.textoEnlace} numberOfLines={1}>
            {sesion.cuenta.email ?? 'Sesión iniciada'}
          </Text>
          <Text style={styles.ayuda}>Sesión iniciada en este celu.</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.tarjeta}>
      <Text style={styles.ayuda}>
        Con una cuenta vas a poder guardar una copia de tus datos para no perderlos si cambiás de celu. Es opcional:
        sin cuenta, la app funciona igual.
      </Text>
      <Pressable
        onPress={onAbrirEntrar}
        style={({ pressed }) => [styles.botonGuardar, styles.botonCuenta, pressed && styles.presionado]}
        accessibilityRole="button"
      >
        <Text style={styles.textoGuardar}>Crear cuenta o iniciar sesión</Text>
      </Pressable>
    </View>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={styles.seccion}>
      <Text style={styles.tituloSeccion} accessibilityRole="header">
        {titulo}
      </Text>
      {children}
    </View>
  );
}

// En Perfil, un perfil de antes puede seguir sin nivel ni lugar (el coach asume los de por defecto).
const VALIDACION = { nivelYLugarOpcionales: true };

// Datos, objetivos, nivel y lugar editables. Al guardar, las metas se recalculan solas (salen del perfil).
// Borra todo: lo del servidor (DELETE /usuario) y, si salió bien, lo del celu. Pide confirmar dos veces.
// Las fuentes de los datos (con su licencia, como pide la de Open Food Facts) y los créditos.
// Plegado de entrada: está para quien lo busque, sin ocupar media pantalla.
function AcercaDe() {
  const [abierto, setAbierto] = useState(false);
  return (
    <View style={[styles.tarjeta, styles.acercaDe]}>
      <Pressable
        onPress={() => setAbierto((a) => !a)}
        hitSlop={6}
        style={({ pressed }) => [styles.filaDesplegable, pressed && styles.presionado]}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
      >
        <Text style={[styles.textoEnlace, styles.flex]}>Fuentes de datos y créditos</Text>
        <Ionicons name={abierto ? 'chevron-up' : 'chevron-down'} size={18} color={colores.textoSecundario} />
      </Pressable>
      {abierto && <DetalleAcercaDe />}
    </View>
  );
}

function DetalleAcercaDe() {
  return (
    <>
      <Text style={[styles.subtitulo, styles.subtituloCreditos]}>Fuentes de datos</Text>
      {FUENTES_DATOS.map((f) => (
        <View key={f.nombre} style={styles.fuente}>
          <Pressable onPress={() => Linking.openURL(f.url)} hitSlop={4} accessibilityRole="link">
            <Text style={styles.enlace}>{f.nombre}</Text>
          </Pressable>
          <Text style={styles.ayuda}>{f.usoEnLaApp}</Text>
          <Text style={styles.ayuda}>Licencia: {f.licencia}</Text>
        </View>
      ))}
      <Text style={[styles.subtitulo, styles.subtituloCreditos]}>Créditos</Text>
      {CREDITOS.map((c) => (
        <Text key={c.que} style={styles.ayuda}>
          <Text style={styles.negrita}>{c.que}:</Text> {c.quien}
        </Text>
      ))}
    </>
  );
}

// Solo en desarrollo: un mes de datos inventados para probar todo (Tu semana, gráficos, fuerza,
// récords). Completa solo los días vacíos y lo inventado se puede sacar sin tocar lo real.
// Se hace con la app desmontada (como "Borrar mis datos") para que ningún estado lo pise.
function DatosFalsos({ perfil }: { perfil: PerfilUsuario }) {
  const reiniciar = useReiniciarApp();

  const leerTodo = async (): Promise<DatosApp> => {
    const [comidas, pesos, mediciones, agua, sesiones, actividad] = await Promise.all([
      leerDiarioComidas(),
      leerPesos(),
      leerMediciones(),
      leerAgua(),
      leerHistorialEntreno(),
      leerHistorial(),
    ]);
    return { comidas, pesos, mediciones, agua, sesiones, actividad };
  };
  const guardarTodo = (d: DatosApp) =>
    Promise.all([
      guardarDiarioComidas(d.comidas),
      guardarPesos(d.pesos),
      guardarMediciones(d.mediciones),
      guardarAgua(d.agua),
      guardarHistorialEntreno(d.sesiones),
      guardarHistorial(d.actividad),
    ]);

  const cargar = () =>
    reiniciar(async () => {
      const { datos, diasActividad } = sumarDatosFalsos(await leerTodo(), generarDatosFalsos(perfil, new Date()));
      await guardarTodo(datos);
      await guardarDiasActividadFalsos([...new Set([...(await leerDiasActividadFalsos()), ...diasActividad])]);
    });

  const quitar = () =>
    reiniciar(async () => {
      await guardarTodo(quitarDatosFalsos(await leerTodo(), await leerDiasActividadFalsos()));
      await guardarDiasActividadFalsos([]);
    });

  return (
    <>
      <Pressable
        onPress={() =>
          Alert.alert(
            'Cargar datos falsos',
            `Suma ${DIAS_FALSOS} días inventados de comidas, peso, medidas, agua, entrenos y pasos. Solo completa los días que no tienen nada: lo tuyo no se toca.`,
            [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Cargar', onPress: cargar },
            ],
          )
        }
        style={({ pressed }) => [styles.botonDesarrollo, pressed && styles.presionado]}
        accessibilityRole="button"
      >
        <Text style={styles.textoGuardar}>Cargar datos falsos de un mes</Text>
      </Pressable>
      <Pressable
        onPress={quitar}
        style={({ pressed }) => [styles.botonDesarrollo, styles.botonSecundarioDev, pressed && styles.presionado]}
        accessibilityRole="button"
      >
        <Text style={styles.textoGuardar}>Quitar los datos falsos</Text>
      </Pressable>
      <Text style={styles.ayuda}>Quitar saca solo lo inventado y deja todo lo que cargaste vos.</Text>
    </>
  );
}

function BorrarMisDatos() {
  const reiniciar = useReiniciarApp();
  const cliente = useMemo(() => crearClienteApi({ dispositivo: leerIdDispositivo }), []);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const borrar = async () => {
    setBorrando(true);
    setError(null);
    try {
      await borrarMisDatos({
        borrarEnServidor: () => cliente.borrarUsuario(),
        borrarEnCelu: () =>
          reiniciar(async () => {
            await cancelarTodosLosAvisos();
            await borrarTodoEnCelu();
          }),
      });
    } catch (e) {
      setError(mensajeErrorBorrado(e));
      setBorrando(false);
    }
  };

  const confirmarDeNuevo = () =>
    Alert.alert('¿Seguro?', 'Se borra todo y no se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sí, borrar todo', style: 'destructive', onPress: borrar },
    ]);

  const confirmar = () =>
    Alert.alert(
      '¿Borrar todos tus datos?',
      'Se borran de este celu tu perfil, tus rutinas, entrenos, comidas, pasos y la charla con el coach, y del ' +
        'servidor lo que guardamos sobre tu uso del coach. La app vuelve a empezar de cero.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Borrar', style: 'destructive', onPress: confirmarDeNuevo },
      ],
    );

  return (
    <View style={styles.tarjeta}>
      <Text style={styles.ayuda}>
        Casi todo lo que cargás queda solo en este celu. En el servidor guardamos únicamente cuántas veces por día
        usás el coach y la foto.
      </Text>
      <Pressable
        onPress={confirmar}
        disabled={borrando}
        style={({ pressed }) => [styles.botonBorrar, (pressed || borrando) && styles.presionado]}
        accessibilityRole="button"
        accessibilityState={{ disabled: borrando, busy: borrando }}
      >
        {borrando ? (
          <ActivityIndicator color={colores.acento} />
        ) : (
          <Text style={styles.textoBorrar}>Borrar mis datos</Text>
        )}
      </Pressable>
      {error && <Text style={styles.errorBorrar}>{error}</Text>}
    </View>
  );
}

function FormularioPerfil({ perfil, onGuardar }: { perfil: PerfilUsuario; onGuardar: (p: PerfilUsuario) => void }) {
  const [borrador, setBorrador] = useState<BorradorPerfil>(() => borradorDe(perfil));
  const [cambiado, setCambiado] = useState(false);
  const errores = erroresPerfil(borrador, VALIDACION);
  const nuevo = perfilDesdeBorrador(
    borrador,
    { esPremium: perfil.esPremium, kcalPersonalizadas: perfil.kcalPersonalizadas },
    VALIDACION,
  );

  const cambiar = (cambios: Partial<BorradorPerfil>) => {
    setBorrador((b) => ({ ...b, ...cambios }));
    setCambiado(true);
  };

  return (
    <View style={[styles.tarjeta, styles.formulario]}>
      <CamposDatos borrador={borrador} errores={errores} onCambiar={cambiar} />
      <CamposObjetivos borrador={borrador} errores={errores} onCambiar={cambiar} />
      <CampoNivel borrador={borrador} errores={errores} onCambiar={cambiar} avisarSinElegir />
      <CampoLugar borrador={borrador} errores={errores} onCambiar={cambiar} avisarSinElegir />
      {cambiado && nuevo && (
        <Text style={styles.ayuda}>
          Con estos datos, el objetivo recomendado pasa a {formatearNumero(kcalRecomendadas(nuevo))} kcal por día
          {nuevo.kcalPersonalizadas !== null &&
            ` (seguís usando tus ${formatearNumero(nuevo.kcalPersonalizadas)} kcal personalizadas)`}
          .
        </Text>
      )}
      <Pressable
        onPress={() => nuevo && onGuardar(nuevo)}
        disabled={!cambiado || !nuevo}
        style={({ pressed }) => [
          styles.botonGuardar,
          (!cambiado || !nuevo) && styles.apagado,
          pressed && styles.presionado,
        ]}
        accessibilityRole="button"
      >
        <Text style={styles.textoGuardar}>Guardar cambios</Text>
      </Pressable>
    </View>
  );
}

// Los videos marcados con "¿El video no sirve?", con opción de quitar la marca.
function VideosReportados() {
  const [reportes, setReportes] = useState<readonly VideoReportado[] | null>(null);

  useEffect(() => {
    let vigente = true;
    leerVideosReportados().then((leidos) => {
      if (vigente) setReportes(leidos);
    });
    return () => {
      vigente = false;
    };
  }, []);

  const quitar = async (r: VideoReportado) => {
    // Se lee lo guardado justo antes de escribir, para no pisar otras marcas.
    const nuevos = quitarReporte(await leerVideosReportados(), r.ejercicioId, r.youtubeId);
    setReportes(nuevos);
    await guardarVideosReportados(nuevos).catch(() => {});
  };

  if (reportes === null) return null;
  if (reportes.length === 0) {
    return <Text style={styles.ayuda}>No marcaste ningún video. Si uno no sirve, avisanos desde el ejercicio.</Text>;
  }
  return (
    <View style={styles.tarjeta}>
      {reportesRecientes(reportes).map((r, i) => (
        <View key={`${r.ejercicioId}-${r.youtubeId}`} style={[styles.filaVideo, i > 0 && styles.separador]}>
          <View style={styles.flex}>
            <Text style={styles.nombreVideo}>{buscarEjercicioPorId(r.ejercicioId)?.nombre ?? r.ejercicioId}</Text>
            <Text style={styles.ayuda}>Marcado el {formatearFechaCorta(new Date(r.fecha))}</Text>
          </View>
          <Pressable
            onPress={() => quitar(r)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Quitar la marca de ${buscarEjercicioPorId(r.ejercicioId)?.nombre ?? 'este video'}`}
          >
            <Text style={styles.quitar}>Quitar</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

// El registro de peso: la tendencia, si hay pesos anotados.
// Sólo en iPhone y apagado de entrada. Al prenderlo pide el permiso de Salud (leer y escribir el peso).
function PesoAppleSalud() {
  const { saludPosible, saludActiva, activarSalud, apagarSalud } = usePeso();
  const [pidiendo, setPidiendo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  if (!saludPosible) return null;
  const cambiarSalud = async (prender: boolean) => {
    setAviso(null);
    if (!prender) return apagarSalud();
    setPidiendo(true);
    const resultado = await activarSalud();
    setPidiendo(false);
    if (resultado === 'no-disponible') setAviso(AVISO_SALUD_NO_DISPONIBLE);
  };
  return (
    <View style={styles.tarjeta}>
      <View style={styles.filaEnlace}>
        <View style={styles.flex}>
          <Text style={styles.textoEnlace}>{TITULO_PESO_APPLE_SALUD}</Text>
          <Text style={styles.ayuda}>{AYUDA_PESO_APPLE_SALUD}</Text>
        </View>
        <Switch
          value={saludActiva}
          disabled={pidiendo}
          onValueChange={cambiarSalud}
          trackColor={{ false: colores.tarjetaElevada, true: colores.acento }}
          accessibilityLabel={TITULO_PESO_APPLE_SALUD}
        />
      </View>
      {aviso && <Text style={styles.ayuda}>{aviso}</Text>}
    </View>
  );
}

function FilaPeso({ onPress }: { onPress: () => void }) {
  const { pesos } = usePeso();
  const ultimo = useMemo(() => tendenciaPeso(pesos).at(-1), [pesos]);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tarjeta, styles.filaEnlace, pressed && styles.presionado]}
      accessibilityRole="button"
    >
      <View style={styles.flex}>
        <Text style={styles.textoEnlace}>Registro de peso</Text>
        <Text style={styles.ayuda}>
          {ultimo ? `Tendencia: ${textoKg(ultimo.tendencia)} kg` : 'Anotá tu peso cuando quieras y mirá la tendencia.'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colores.textoSecundario} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  flex: { flex: 1 },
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
  contenido: { padding: espacios.m, gap: espacios.l },
  identidad: { alignItems: 'center', gap: espacios.s },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inicial: { color: colores.texto, fontSize: 30, fontWeight: '800' },
  nombre: { color: colores.texto, fontSize: 22, fontWeight: '800' },
  seccion: { gap: espacios.s + 4 },
  tituloSeccion: { color: colores.texto, fontSize: 20, fontWeight: '800' },
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m + 4 },
  filaEnlace: { flexDirection: 'row', alignItems: 'center', gap: espacios.s },
  textoEnlace: { color: colores.texto, fontSize: 16, fontWeight: '700', marginBottom: 2 },
  formulario: { gap: espacios.l - 4 },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  botonGuardar: {
    height: 52,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoGuardar: { color: colores.texto, fontSize: 16, fontWeight: '800' },
  botonCuenta: { marginTop: espacios.m },
  botonBorrar: {
    marginTop: espacios.m,
    height: 52,
    borderRadius: radios.pill,
    borderWidth: 1,
    borderColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoBorrar: { color: colores.acento, fontSize: 16, fontWeight: '800' },
  errorBorrar: { color: colores.acentoSuave, fontSize: 13, lineHeight: 19, marginTop: espacios.s },
  botonDesarrollo: {
    height: 52,
    borderRadius: radios.pill,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonSecundarioDev: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colores.borde },
  filaVideo: { flexDirection: 'row', alignItems: 'center', gap: espacios.s, paddingVertical: espacios.s + 2 },
  separador: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colores.borde },
  nombreVideo: { color: colores.texto, fontSize: 15, fontWeight: '700' },
  quitar: { color: colores.acento, fontSize: 15, fontWeight: '700' },
  filaPlan: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espacios.s },
  textoPlan: { color: colores.textoSecundario, fontSize: 16 },
  negrita: { color: colores.texto, fontWeight: '800' },
  botonProbar: {
    paddingHorizontal: espacios.m,
    height: 40,
    borderRadius: radios.pill,
    backgroundColor: colores.oroFondo,
    borderWidth: 1,
    borderColor: colores.oroBorde,
    justifyContent: 'center',
  },
  textoProbar: { color: colores.oro, fontSize: 14, fontWeight: '800' },
  acercaDe: { gap: espacios.s },
  filaDesplegable: { flexDirection: 'row', alignItems: 'center', gap: espacios.s },
  subtitulo: { color: colores.texto, fontSize: 16, fontWeight: '800' },
  subtituloCreditos: { marginTop: espacios.s },
  fuente: { gap: 2 },
  enlace: { color: colores.acento, fontSize: 15, fontWeight: '700' },
  pie: { alignItems: 'center', gap: 4, marginTop: espacios.s },
  textoPie: { color: colores.textoSecundario, fontSize: 12 },
});
