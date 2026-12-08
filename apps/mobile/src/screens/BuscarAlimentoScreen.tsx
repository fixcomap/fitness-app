import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EtiquetaCoccion } from '../components/comida/AvisoCoccion';
import { BotonFavorito } from '../components/comida/BotonFavorito';
import { HojaAgregarManual, type AbiertaManual } from '../components/comida/HojaAgregarManual';
import { HojaPorcion } from '../components/comida/HojaPorcion';
import { useCoachHabilitado } from '../hooks/useCoachHabilitado';
import { useEsperaCierre } from '../hooks/useEsperaCierre';
import { useComidas } from '../estado/Comidas';
import { ALIMENTOS_CASEROS, buscarAlimentos, normalizar, subtituloAlimento, type Alimento } from '../lib/comida/alimentos';
import { coccionDe } from '../lib/comida/coccion';
import { ALIMENTOS_COMUNES } from '../lib/comida/comunes';
import { buscarEnOffArgentina } from '../lib/comida/offArgentina';
import { pedirBusqueda, pedirProducto } from '../lib/comida/clienteOff';
import { alimentosRecientes, NOMBRE_COMIDA, textoAgregarA, type Comida } from '../lib/comida/diario';
import { NOMBRE_PESTANA, pestanaInicial, pestanasBuscador, type PestanaBuscador } from '../lib/comida/favoritos';
import {
  armarResultados,
  claveFila,
  filasBuscador,
  type FilaBuscador,
  BUSQUEDA_VACIA,
  buscarGuardados,
  conLiquidoDetectado,
  esErrorLimite,
  textoVerMas,
  type ItemResultado,
  type ProductoSinDatos,
  type ResultadoBusquedaOff,
} from '../lib/comida/openFoodFacts';
import type { DatosIniciales } from '../lib/comida/propios';
import { cantidadInicial, type Cantidad } from '../lib/comida/porciones';
import { colores, radios } from '../theme/tema';
import { AVISO_SIN_TACC, filtrarSinTacc, TEXTO_SIN_TACC } from '../lib/comida/sinTacc';
import { SelloSinTacc } from '../components/comida/SelloSinTacc';

// Se busca en Open Food Facts después de dejar de escribir un rato, y desde 3 letras.
const ESPERA_BUSQUEDA_MS = 400;
const MINIMO_LETRAS = 3;
// Cuántos alimentos locales (propios, caseras y comunes) se muestran como mucho.
const MAXIMO_LOCALES = 40;

type EstadoEnvasados =
  | { tipo: 'nada' }
  | { tipo: 'buscando'; consulta: string }
  | { tipo: 'listo'; consulta: string; argentina: ResultadoBusquedaOff; mundo: ResultadoBusquedaOff }
  | { tipo: 'sin-conexion'; consulta: string }
  | { tipo: 'limite'; consulta: string }; // Open Food Facts cortó por muchos pedidos

// Elegir un ingrediente para un plato (desde su desplegable): lo elegido vuelve al plato en vez de ir al
// diario, y no se ofrecen platos (un plato no es ingrediente de otro).
export interface ElegirIngrediente {
  plato: string; // el nombre del plato, para el encabezado
  onElegir: (alimento: Alimento, cantidad: Cantidad) => void;
}

interface BuscarAlimentoScreenProps {
  dia: string;
  comida: Comida;
  onVolver: () => void;
  onEscanear?: () => void; // sin escáner al elegir un ingrediente
  // Crear un alimento propio; conFoto: sacándole foto a la tabla nutricional (abre la cámara).
  onCrear: (datos: DatosIniciales, conFoto?: boolean) => void;
  ingrediente?: ElegirIngrediente;
}

// Buscador: los alimentos propios y las comidas caseras (primero), y productos de Open Food
// Facts; los favoritos y los recientes. Si no está, se puede crear.
export function BuscarAlimentoScreen({
  dia,
  comida,
  onVolver,
  onEscanear,
  onCrear,
  ingrediente,
}: BuscarAlimentoScreenProps) {
  const insets = useSafeAreaInsets();
  const { registros, productos, propios, favoritos, agregar, recordar, crearPropio } = useComidas();
  const [texto, setTexto] = useState('');
  const [pestana, setPestana] = useState<PestanaBuscador>(() => pestanaInicial(favoritos.length > 0));
  // El filtro "Sin TACC": solo los productos que Open Food Facts marca sin gluten.
  const [soloSinTacc, setSoloSinTacc] = useState(false);
  const pestanas = pestanasBuscador(favoritos.length > 0);
  const [elegido, setElegido] = useState<{ alimento: Alimento; cantidad: Cantidad } | null>(null);
  // Se sale del buscador recién cuando la hoja terminó de cerrarse: si el buscador está en un modal (al
  // elegir un ingrediente), cerrar los dos a la vez deja la pantalla en negro en iOS.
  const espera = useEsperaCierre();
  const { habilitado: fotoHabilitada } = useCoachHabilitado();
  const [manual, setManual] = useState<AbiertaManual | null>(null); // "Cargalo a mano", con lo buscado
  const [envasados, setEnvasados] = useState<EstadoEnvasados>({ tipo: 'nada' });
  const [intento, setIntento] = useState(0); // "Reintentar" vuelve a buscar
  // Un producto sin datos que se está pidiendo por código, y el aviso si no se pudo.
  const [pidiendo, setPidiendo] = useState<string | null>(null);
  const [avisoProducto, setAvisoProducto] = useState<string | null>(null);
  const pedido = useRef<AbortController | null>(null);
  useEffect(() => () => pedido.current?.abort(), []);

  const consulta = normalizar(texto);
  // Propios, caseras y comunes de Argentina juntos, lo más parecido arriba; si empatan, los propios (si
  // alguien lo creó, es lo que busca).
  const locales = useMemo(
    () => buscarAlimentos(texto, [...propios, ...ALIMENTOS_CASEROS, ...ALIMENTOS_COMUNES], MAXIMO_LOCALES),
    [propios, texto],
  );
  // La base de Open Food Facts de Argentina: al final de los resultados (también sin conexión).
  const deLaBase = useMemo(
    () => (normalizar(texto).length >= MINIMO_LETRAS ? buscarEnOffArgentina(texto) : []),
    [texto],
  );
  const recientes = useMemo(
    () =>
      alimentosRecientes(registros)
        .filter((alimento) => !ingrediente || alimento.origen !== 'plato')
        .map((alimento): ItemResultado => ({ tipo: 'alimento', alimento: conLiquidoDetectado(alimento) })),
    [registros, ingrediente],
  );
  const listaFavoritos = useMemo(
    () => favoritos.map((alimento): ItemResultado => ({ tipo: 'alimento', alimento })),
    [favoritos],
  );

  useEffect(() => {
    if (consulta.length < MINIMO_LETRAS) return;
    const control = new AbortController();
    const espera = setTimeout(() => {
      setEnvasados({ tipo: 'buscando', consulta });
      pedirBusqueda(consulta, control.signal)
        .then((r) => setEnvasados({ tipo: 'listo', consulta, ...r }))
        .catch((error: unknown) => {
          if (!control.signal.aborted)
            setEnvasados({ tipo: esErrorLimite(error) ? 'limite' : 'sin-conexion', consulta });
        });
    }, ESPERA_BUSQUEDA_MS);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [consulta, intento]);

  // Sólo vale lo que corresponde a lo que está escrito ahora.
  const actual = consulta.length >= MINIMO_LETRAS && 'consulta' in envasados && envasados.consulta === consulta;
  const resultados = useMemo(() => {
    // Los sin datos que ya se crearon o se pidieron por código aparecen con sus datos.
    const guardados = [...propios, ...productos];
    if (actual && envasados.tipo === 'listo') {
      return armarResultados(locales, envasados.argentina, envasados.mundo, guardados, deLaBase);
    }
    // Sin conexión (o mientras busca), también los productos ya usados que coinciden.
    const usados = consulta ? buscarGuardados(productos, consulta) : [];
    return armarResultados(locales, { alimentos: usados, sinDatos: [] }, BUSQUEDA_VACIA, guardados, deLaBase);
  }, [actual, envasados, locales, consulta, productos, propios, deLaBase]);

  // "Ver más" (los dudosos y los sin datos) vale para la búsqueda en que se tocó: al cambiar lo que se busca, se cierra.
  const [verMasDe, setVerMasDe] = useState<string | null>(null);
  const verMas = verMasDe === consulta;
  const hayMas = pestana === 'resultados' && !verMas && resultados.mas.length > 0;

  const buscando = consulta.length >= MINIMO_LETRAS && (!actual || envasados.tipo === 'buscando');
  const todas: FilaBuscador[] =
    pestana === 'resultados'
      ? filasBuscador(resultados, texto, verMas)
      : pestana === 'recientes'
        ? recientes
        : listaFavoritos;
  const lista = soloSinTacc ? filtrarSinTacc(todas) : todas;
  const abrir = (alimento: Alimento) => setElegido({ alimento, cantidad: cantidadInicial(alimento) });

  // Un producto sin datos: la búsqueda a veces no trae las kcal que el producto sí tiene, así que
  // primero se pide por código. Si tampoco las tiene, "Crear alimento" con lo que se sabe.
  const completar = (producto: ProductoSinDatos) => {
    pedido.current?.abort();
    const control = new AbortController();
    pedido.current = control;
    setPidiendo(producto.codigo);
    setAvisoProducto(null);
    // Para un ingrediente no se sale del buscador: se carga a mano con su nombre.
    const crear = () =>
      ingrediente
        ? setManual({ comida, nombreInicial: producto.nombre, textoBoton: 'Agregar ingrediente' })
        : onCrear({ nombre: producto.nombre, marca: producto.marca ?? undefined, codigo: producto.codigo });
    pedirProducto(producto.codigo, control.signal)
      .then((r) => {
        if (control.signal.aborted) return;
        if (r.tipo === 'encontrado') {
          recordar(r.alimento);
          abrir(r.alimento);
        } else crear();
      })
      .catch((error: unknown) => {
        if (control.signal.aborted) return;
        // Sin conexión no se puede saber si tiene datos: se carga con la etiqueta.
        if (esErrorLimite(error)) {
          setAvisoProducto('Open Food Facts está recibiendo muchos pedidos. Probá de nuevo en un momento.');
        } else crear();
      })
      .finally(() => {
        if (!control.signal.aborted) setPidiendo(null);
      });
  };

  return (
    <View style={[styles.pantalla, { paddingTop: insets.top + 8 }]}>
      <View style={styles.encabezado}>
        <Pressable
          onPress={onVolver}
          hitSlop={8}
          style={styles.botonRedondo}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <Ionicons name="chevron-back" size={20} color={colores.texto} />
        </Pressable>
        <View style={styles.flex}>
          <Text style={styles.agregarA}>{ingrediente ? 'Agregar ingrediente a' : 'Agregar a'}</Text>
          <Text style={styles.titulo} accessibilityRole="header" numberOfLines={1}>
            {ingrediente ? ingrediente.plato : NOMBRE_COMIDA[comida]}
          </Text>
        </View>
      </View>

      <View style={styles.buscador}>
        <Ionicons name="search" size={18} color={colores.textoSecundario} />
        <TextInput
          value={texto}
          onChangeText={(t) => {
            setTexto(t);
            setPestana('resultados');
          }}
          placeholder="Milanesa, yogur, alfajor…"
          placeholderTextColor={colores.textoSecundario}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          style={styles.entrada}
          accessibilityLabel="Buscar alimento"
        />
        {onEscanear && (
          <Pressable
            onPress={onEscanear}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Escanear código de barras"
          >
            <Ionicons name="barcode-outline" size={22} color={colores.textoSecundario} />
          </Pressable>
        )}
      </View>

      <View style={styles.pestanas} accessibilityRole="tablist">
        {pestanas.map((p) => (
          <Pressable
            key={p}
            onPress={() => setPestana(p)}
            style={[styles.pestana, pestana === p && styles.pestanaActiva]}
            accessibilityRole="tab"
            accessibilityState={{ selected: pestana === p }}
          >
            <Text style={[styles.textoPestana, pestana === p && styles.textoPestanaActiva]}>
              {NOMBRE_PESTANA[p]}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.filtros}>
        <Pressable
          onPress={() => setSoloSinTacc((s) => !s)}
          style={[styles.filtro, soloSinTacc && styles.filtroActivo]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: soloSinTacc }}
          accessibilityLabel="Mostrar solo productos Sin TACC"
        >
          <Ionicons name={soloSinTacc ? 'checkmark' : 'filter-outline'} size={14} color={soloSinTacc ? colores.verde : colores.textoSecundario} />
          <Text style={[styles.textoFiltro, soloSinTacc && styles.textoFiltroActivo]}>{TEXTO_SIN_TACC}</Text>
        </Pressable>
      </View>
      {soloSinTacc && <Text style={styles.avisoFiltro}>{AVISO_SIN_TACC}</Text>}

      {avisoProducto && (
        <Text style={styles.aviso} accessibilityLiveRegion="polite">
          {avisoProducto}
        </Text>
      )}

      <FlatList
        data={lista}
        keyExtractor={claveFila}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        renderItem={({ item }) =>
          item.tipo === 'titulo' ? (
            <Text style={styles.tituloSeccion}>{item.texto}</Text>
          ) : item.tipo === 'alimento' ? (
            <Fila alimento={item.alimento} dudoso={item.dudoso === true} onPress={() => abrir(item.alimento)} />
          ) : (
            <FilaSinDatos
              producto={item.producto}
              pidiendo={pidiendo === item.producto.codigo}
              onPress={() => {
                if (pidiendo === null) completar(item.producto);
              }}
            />
          )
        }
        ListHeaderComponent={
          pestana !== 'resultados' || !actual ? undefined : envasados.tipo === 'sin-conexion' ? (
            <Text style={styles.aviso}>Sin conexión: mostramos las comidas caseras y los productos que ya usaste.</Text>
          ) : envasados.tipo === 'limite' ? (
            <Pressable onPress={() => setIntento((i) => i + 1)} accessibilityRole="button">
              <Text style={styles.aviso}>
                Open Food Facts está recibiendo muchos pedidos. Probá de nuevo en un momento.{' '}
                <Text style={styles.reintentar}>Reintentar</Text>
              </Text>
            </Pressable>
          ) : undefined
        }
        ListFooterComponent={
          pestana !== 'resultados' || consulta.length === 0 ? undefined : buscando ? (
            <View style={styles.buscando}>
              <ActivityIndicator color={colores.textoSecundario} />
              <Text style={styles.textoVacio}>Buscando productos…</Text>
            </View>
          ) : (
            // Al final de los resultados, y también cuando no hay ninguno.
            <View>
              {hayMas && (
                <Pressable
                  onPress={() => setVerMasDe(consulta)}
                  style={({ pressed }) => [styles.verMas, pressed && styles.presionado]}
                  accessibilityRole="button"
                >
                  <Text style={styles.textoVerMas}>{textoVerMas(resultados.mas)}</Text>
                  <Ionicons name="chevron-down" size={18} color={colores.textoSecundario} />
                </Pressable>
              )}
              <Pressable
                onPress={() =>
                  setManual({
                    comida,
                    nombreInicial: texto.trim(),
                    ...(ingrediente && { textoBoton: 'Agregar ingrediente' }),
                  })
                }
                style={({ pressed }) => [styles.crear, pressed && styles.presionado]}
                accessibilityRole="button"
              >
                <Ionicons name="create-outline" size={22} color={colores.acento} />
                <View style={styles.flex}>
                  <Text style={styles.textoCrear}>¿No lo encontrás? Cargalo a mano</Text>
                  <Text style={styles.subtitulo}>Con los valores de la etiqueta, por porción.</Text>
                </View>
              </Pressable>
            </View>
          )
        }
        ListEmptyComponent={
          <Text style={styles.textoVacio}>
            {soloSinTacc && todas.length > 0
              ? 'Ninguno de estos está marcado Sin TACC.'
              : pestana === 'favoritos'
              ? 'Tocá la estrella de un alimento para tenerlo siempre a mano acá.'
              : pestana === 'recientes'
                ? 'Acá aparecen los últimos alimentos que cargaste.'
                : consulta.length === 0
                  ? 'Escribí qué comiste, o escaneá el código del envase.'
                  : actual && envasados.tipo === 'listo' && !hayMas
                    ? 'No encontramos nada con ese nombre.'
                    : ''}
          </Text>
        }
      />

      <HojaPorcion
        abierta={elegido}
        textoBoton={ingrediente ? 'Agregar ingrediente' : textoAgregarA(comida)}
        onConfirmar={(alimento, cantidad) => {
          if (ingrediente) ingrediente.onElegir(alimento, cantidad);
          else agregar(dia, comida, alimento, cantidad);
          setElegido(null);
          espera.despues(onVolver);
        }}
        onCerrar={() => setElegido(null)}
        onCerrada={espera.cerrado}
      />

      <HojaAgregarManual
        abierta={manual}
        onAgregar={(c, alimento, cantidad, { guardar, favorito }) => {
          if (guardar) crearPropio(alimento, { favorito });
          if (ingrediente) ingrediente.onElegir(alimento, cantidad);
          else agregar(dia, c, alimento, cantidad);
          setManual(null);
          espera.despues(onVolver);
        }}
        // Un ingrediente vuelve al plato: ahí no se crea un alimento con la foto.
        onFotoTabla={
          fotoHabilitada && !ingrediente
            ? (_c, nombre) => {
                setManual(null);
                espera.despues(() => onCrear({ nombre: nombre || undefined }, true));
              }
            : undefined
        }
        onCerrar={() => setManual(null)}
        onCerrada={espera.cerrado}
      />
    </View>
  );
}

// dudoso: sus valores no cierran o son absurdos; se puede cargar igual, pero se avisa.
function Fila({ alimento, dudoso, onPress }: { alimento: Alimento; dudoso: boolean; onPress: () => void }) {
  const estado = coccionDe(alimento)?.estado;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.fila, pressed && styles.presionado]}
      accessibilityRole="button"
    >
      <View style={styles.flex}>
        <Text style={styles.nombre} numberOfLines={2}>
          {alimento.nombre}
        </Text>
        {estado && (
          <View style={styles.estadoCoccion}>
            <EtiquetaCoccion estado={estado} />
          </View>
        )}
        <Text style={styles.subtitulo} numberOfLines={1}>
          {subtituloAlimento(alimento)}
          {dudoso && <Text style={styles.sinDatos}> · Datos dudosos</Text>}
        </Text>
        <SelloSinTacc alimento={alimento} />
      </View>
      <BotonFavorito alimento={alimento} tamano={20} />
      <View style={styles.mas}>
        <Ionicons name="add" size={20} color={colores.texto} />
      </View>
    </Pressable>
  );
}

// Está en Open Food Facts pero sin kcal: al tocarlo, se completa.
function FilaSinDatos({
  producto,
  pidiendo,
  onPress,
}: {
  producto: ProductoSinDatos;
  pidiendo: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.fila, pressed && styles.presionado]}
      accessibilityRole="button"
      accessibilityHint="Completalo con los datos de la etiqueta"
      accessibilityState={{ busy: pidiendo }}
    >
      <View style={styles.flex}>
        <Text style={styles.nombre} numberOfLines={2}>
          {producto.nombre}
        </Text>
        <Text style={styles.subtitulo} numberOfLines={1}>
          {producto.marca ?? 'Envasado'} · <Text style={styles.sinDatos}>Sin datos nutricionales</Text>
        </Text>
      </View>
      <View style={[styles.mas, styles.masSinDatos]}>
        {pidiendo ? (
          <ActivityIndicator size="small" color={colores.texto} />
        ) : (
          <Ionicons name="create-outline" size={18} color={colores.texto} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo, paddingHorizontal: 16 },
  flex: { flex: 1 },
  presionado: { opacity: 0.7 },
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
  buscador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    borderRadius: radios.medio,
    borderWidth: 1.5,
    borderColor: colores.acento,
    backgroundColor: colores.tarjeta,
    paddingHorizontal: 14,
  },
  entrada: { flex: 1, color: colores.texto, fontSize: 17, padding: 0 },
  filtros: { flexDirection: 'row', gap: 8, marginTop: 4, marginBottom: 8 },
  filtro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colores.borde,
  },
  filtroActivo: { borderColor: colores.verde, backgroundColor: colores.verdeFondo },
  textoFiltro: { color: colores.textoSecundario, fontSize: 13, fontWeight: '700' },
  textoFiltroActivo: { color: colores.verde },
  avisoFiltro: { color: colores.textoSecundario, fontSize: 12, lineHeight: 17, marginBottom: 8 },
  pestanas: {
    flexDirection: 'row',
    backgroundColor: colores.tarjeta,
    borderRadius: 14,
    padding: 4,
    marginTop: 14,
    marginBottom: 6,
  },
  pestana: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  pestanaActiva: { backgroundColor: colores.tarjetaElevada },
  textoPestana: { color: colores.textoSecundario, fontSize: 15, fontWeight: '700' },
  textoPestanaActiva: { color: colores.texto },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colores.borde,
  },
  nombre: { color: colores.texto, fontSize: 16, fontWeight: '700' },
  subtitulo: { color: colores.textoSecundario, fontSize: 13, marginTop: 3 },
  estadoCoccion: { flexDirection: 'row', marginTop: 4 },
  mas: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crear: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 },
  verMas: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14 },
  textoVerMas: { color: colores.textoSecundario, fontSize: 15, fontWeight: '700' },
  textoCrear: { color: colores.acento, fontSize: 16, fontWeight: '800' },
  reintentar: { color: colores.texto, fontWeight: '800', textDecorationLine: 'underline' },
  sinDatos: { color: colores.acentoSuave },
  masSinDatos: { backgroundColor: colores.tarjeta },
  aviso: { color: colores.acentoSuave, fontSize: 13, paddingVertical: 10 },
  tituloSeccion: {
    color: colores.textoSecundario,
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingTop: 18,
    paddingBottom: 6,
  },
  buscando: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  textoVacio: { color: colores.textoSecundario, fontSize: 14, textAlign: 'center', paddingVertical: 24 },
});
