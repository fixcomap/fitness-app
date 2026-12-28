import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { type ComponentProps, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CuernosFondo, proporcionCuernos } from '../components/estilo/CuernosFondo';
import { TextoConTextura } from '../components/estilo/TextoConTextura';
import type { PerfilUsuario } from '../lib/perfil';
import { colores, espacios, radios } from '../theme/tema';
import { OnboardingScreen } from './OnboardingScreen';

type NombreIcono = ComponentProps<typeof Ionicons>['name'];

// Las pestañas de abajo, en el mismo orden y con los mismos íconos que Tabs.tsx.
const PESTANAS: readonly { nombre: string; icono: NombreIcono }[] = [
  { nombre: 'Inicio', icono: 'home-outline' },
  { nombre: 'Entreno', icono: 'barbell-outline' },
  { nombre: 'Comida', icono: 'restaurant-outline' },
  { nombre: 'Actividad', icono: 'pulse-outline' },
  { nombre: 'Coach', icono: 'chatbubble-outline' },
];

// Una pantalla del tutorial por pestaña: qué hay y dónde está.
const TUTORIAL: readonly { titulo: string; texto: string; donde: string }[] = [
  {
    titulo: 'Tu día de un vistazo',
    texto: 'Las calorías y los macros que te quedan, tu semana, tu peso y un consejo para hoy.',
    donde: 'Tu perfil y tus metas están en el círculo con tu inicial, arriba a la derecha.',
  },
  {
    titulo: 'Tus rutinas',
    texto: 'Armá tus rutinas por día, empezá la sesión y tildá cada serie. El descanso se cuenta solo.',
    donde: 'También tenés el historial de tus entrenos y el catálogo de ejercicios.',
  },
  {
    titulo: 'Lo que comés',
    texto: 'Buscá un alimento, escaneá el código de barras, sacale una foto al plato o decilo con la voz.',
    donde: 'Cada comida del día tiene su lugar, y el agua también.',
  },
  {
    titulo: 'Lo que te movés',
    texto: 'Tus pasos y tus minutos activos de la semana. Lo que gastás se suma a lo que podés comer.',
    donde: 'Si el celu no cuenta los pasos, los podés cargar a mano.',
  },
  {
    titulo: 'Tu coach',
    texto: 'Preguntale lo que quieras sobre tu entreno y tu comida: te responde con tus datos.',
    donde: 'El coach es parte de Premium.',
  },
];

type Fase = 'portada' | 'tutorial' | 'bienvenida' | 'datos';

const vibrar = () => Haptics.selectionAsync().catch(() => {});

// La primera vez que se abre la app: la portada, un tutorial corto de las pestañas, la bienvenida y recién ahí
// el onboarding con los datos. No se guarda en qué fase va: si se cierra la app antes de terminar, arranca de nuevo.
export function PrimeraVezScreen({ onListo }: { onListo: (perfil: PerfilUsuario) => void }) {
  const [fase, setFase] = useState<Fase>('portada');

  if (fase === 'datos') return <OnboardingScreen onListo={onListo} />;
  if (fase === 'portada') return <Portada onComenzar={() => setFase('tutorial')} />;
  if (fase === 'bienvenida') return <Bienvenida onSeguir={() => setFase('datos')} />;
  return <Tutorial onTerminar={() => setFase('bienvenida')} />;
}

// Entrada escalonada: un valor de 0 a 1 por cada parte de la pantalla, uno detrás del otro.
function useEntrada(partes: number, { demora = 0, cada = 160 } = {}) {
  const [valores] = useState(() => Array.from({ length: partes }, () => new Animated.Value(0)));
  useEffect(() => {
    Animated.sequence([
      Animated.delay(demora),
      Animated.stagger(
        cada,
        valores.map((v) =>
          Animated.spring(v, { toValue: 1, useNativeDriver: true, damping: 14, stiffness: 120, mass: 0.9 }),
        ),
      ),
    ]).start();
  }, [valores, demora, cada]);
  return valores;
}

// Aparece subiendo desde abajo.
const subir = (v: Animated.Value, distancia = 24) => ({
  opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
  transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distancia, 0] }) }],
});

// El botón principal "late" despacio, para invitar a tocarlo.
function useLatido(demora: number) {
  const [escala] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const latido = Animated.sequence([
      Animated.delay(demora),
      Animated.loop(
        Animated.sequence([
          Animated.timing(escala, { toValue: 1.04, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.timing(escala, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          Animated.delay(500),
        ]),
      ),
    ]);
    latido.start();
    return () => latido.stop();
  }, [escala, demora]);
  return { transform: [{ scale: escala }] };
}

function Portada({ onComenzar }: { onComenzar: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const anchoCuernos = Math.round(width * 0.9);
  const [cuernos, titulo, lema, boton] = useEntrada(4, { demora: 150, cada: 220 });
  const latido = useLatido(1800);
  return (
    <View style={[styles.pantalla, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, espacios.m) }]}>
      <View style={styles.centro}>
        <Animated.View
          style={{
            width: anchoCuernos,
            height: anchoCuernos * proporcionCuernos * 0.55,
            opacity: cuernos,
            transform: [{ scale: cuernos.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
          }}
        >
          <CuernosFondo ancho={anchoCuernos} style={{ top: 0, left: 0 }} />
        </Animated.View>
        {/* El nombre cae grande y se "estampa", como los títulos de las pestañas. */}
        <Animated.View
          style={[
            styles.centrado,
            {
              opacity: titulo.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
              transform: [{ scale: titulo.interpolate({ inputRange: [0, 1], outputRange: [1.8, 1] }) }],
            },
          ]}
        >
          <TextoConTextura tamano={84}>UnaMás</TextoConTextura>
        </Animated.View>
        <Animated.Text style={[styles.lema, subir(lema)]}>Entrená, comé y movete mejor.{'\n'}Siempre una más.</Animated.Text>
      </View>
      <Animated.View style={[styles.pie, subir(boton, 40)]}>
        <Animated.View style={[styles.filaBoton, latido]}>
          <Boton texto="Comenzar" onPress={onComenzar} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// El tutorial es un carrusel: se pasa deslizando o con los botones. Todo lo que se mueve sale de cuánto se deslizó
// (scrollX), así acompaña al dedo: cada parte de la pantalla se corre a otra velocidad (parallax).
function Tutorial({ onTerminar }: { onTerminar: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [scrollX] = useState(() => new Animated.Value(0));
  const carrusel = useRef<ScrollViewInstance>(null);
  const [paso, setPaso] = useState(0);
  const [anchoBarra, setAnchoBarra] = useState(0);
  const [entrada] = useEntrada(1);
  const ultimo = paso === TUTORIAL.length - 1;

  const irA = (i: number) => carrusel.current?.scrollTo({ x: i * width, animated: true });
  const alTerminarDeslizar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const nuevo = Math.round(e.nativeEvent.contentOffset.x / width);
    if (nuevo !== paso) {
      setPaso(nuevo);
      vibrar();
    }
  };

  // De 0 a 1 mientras la pantalla i está en el centro (rango: una pantalla antes y una después).
  const alrededor = (i: number, salida: readonly [number | string, number | string, number | string]) =>
    scrollX.interpolate({
      inputRange: [(i - 1) * width, i * width, (i + 1) * width],
      outputRange: salida as unknown as number[],
      extrapolate: 'clamp',
    });

  const anchoPestana = anchoBarra / PESTANAS.length;

  return (
    // El fondo queda quieto y lo de adentro aparece: si se transparentara la pantalla entera, se vería blanco detrás.
    <View style={[styles.pantalla, { paddingTop: insets.top + espacios.m, paddingBottom: Math.max(insets.bottom, espacios.m) }]}>
      <Animated.View style={[styles.flex, subir(entrada, 30)]}>
      <View style={styles.filaArriba}>
        {/* Las barritas del progreso, como en el onboarding: se llenan mientras deslizás. */}
        <View style={styles.pasos}>
          {TUTORIAL.map((_, i) => (
            <View key={i} style={styles.barraPaso}>
              <Animated.View
                style={[
                  styles.barraPasoLlena,
                  {
                    transform: [
                      {
                        scaleX: scrollX.interpolate({
                          inputRange: [(i - 1) * width, i * width],
                          outputRange: [0, 1],
                          extrapolate: 'clamp',
                        }),
                      },
                    ],
                  },
                ]}
              />
            </View>
          ))}
        </View>
        <Pressable onPress={onTerminar} hitSlop={12} accessibilityRole="button">
          <Text style={styles.textoSaltar}>Saltar</Text>
        </Pressable>
      </View>

      <Animated.ScrollView
        ref={carrusel}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
        onMomentumScrollEnd={alTerminarDeslizar}
        style={styles.flex}
      >
        {TUTORIAL.map((pantalla, i) => (
          <View key={pantalla.titulo} style={[styles.diapositiva, { width }]}>
            <Animated.View
              style={[
                styles.circuloIcono,
                {
                  opacity: alrededor(i, [0, 1, 0]),
                  transform: [
                    { translateX: alrededor(i, [width * 0.5, 0, -width * 0.5]) },
                    { scale: alrededor(i, [0.3, 1, 0.3]) },
                    { rotate: alrededor(i, ['-45deg', '0deg', '45deg']) },
                  ],
                },
              ]}
            >
              <Ionicons name={PESTANAS[i].icono} size={60} color={colores.acento} />
            </Animated.View>
            <Animated.View
              style={[
                styles.anchoCompleto,
                {
                  opacity: alrededor(i, [0, 1, 0]),
                  transform: [{ translateX: alrededor(i, [width * 0.25, 0, -width * 0.25]) }],
                },
              ]}
            >
              {/* A todo el ancho: con el ancho justo, Android a veces manda la última palabra a otra línea y la corta. */}
              <TextoConTextura tamano={44} numberOfLines={2} style={styles.anchoCompleto}>
                {pantalla.titulo}
              </TextoConTextura>
            </Animated.View>
            <Animated.Text
              style={[
                styles.texto,
                {
                  opacity: alrededor(i, [0, 1, 0]),
                  transform: [{ translateX: alrededor(i, [width * 0.6, 0, -width * 0.6]) }],
                },
              ]}
            >
              {pantalla.texto}
            </Animated.Text>
            <Animated.Text
              style={[
                styles.nota,
                {
                  opacity: alrededor(i, [0, 1, 0]),
                  transform: [{ translateX: alrededor(i, [width * 0.9, 0, -width * 0.9]) }],
                },
              ]}
            >
              {pantalla.donde}
            </Animated.Text>
          </View>
        ))}
      </Animated.ScrollView>

      {/* Dónde está: la barra de abajo de la app. El resaltado se desliza hasta la pestaña de la que se habla. */}
      <View style={styles.dondeEsta}>
        <Text style={styles.etiquetaDonde}>Lo encontrás en la pestaña {PESTANAS[paso].nombre}, abajo</Text>
        <View
          style={styles.barraPestanas}
          onLayout={(e) => setAnchoBarra(e.nativeEvent.layout.width)}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {anchoBarra > 0 && (
            <Animated.View
              style={[
                styles.resaltado,
                {
                  width: anchoPestana - espacios.s,
                  transform: [
                    {
                      translateX: scrollX.interpolate({
                        inputRange: [0, (PESTANAS.length - 1) * width],
                        outputRange: [espacios.xs, (PESTANAS.length - 1) * anchoPestana + espacios.xs],
                        extrapolate: 'clamp',
                      }),
                    },
                  ],
                },
              ]}
            />
          )}
          {PESTANAS.map((p, i) => (
            <View key={p.nombre} style={styles.pestana}>
              <View>
                <Ionicons name={p.icono} size={22} color={colores.textoSecundario} />
                {/* El mismo ícono en rojo encima: se prende y crece cuando le toca. */}
                <Animated.View
                  style={[
                    StyleSheet.absoluteFill,
                    { opacity: alrededor(i, [0, 1, 0]), transform: [{ scale: alrededor(i, [0.6, 1.25, 0.6]) }] },
                  ]}
                >
                  <Ionicons name={p.icono} size={22} color={colores.acento} />
                </Animated.View>
              </View>
              <View>
                <Text style={styles.nombrePestana}>{p.nombre}</Text>
                <Animated.Text
                  style={[styles.nombrePestana, styles.nombrePestanaActual, { opacity: alrededor(i, [0, 1, 0]) }]}
                >
                  {p.nombre}
                </Animated.Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.pie}>
        {paso > 0 && (
          <Pressable onPress={() => irA(paso - 1)} style={styles.botonAtras} accessibilityRole="button">
            <Text style={styles.textoAtras}>Atrás</Text>
          </Pressable>
        )}
        <View style={styles.filaBoton}>
          <Boton texto={ultimo ? 'Listo' : 'Seguir'} onPress={() => (ultimo ? onTerminar() : irA(paso + 1))} />
        </View>
      </View>
      </Animated.View>
    </View>
  );
}

function Bienvenida({ onSeguir }: { onSeguir: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const anchoCuernos = Math.round(width * 0.64);
  const [cuernos, titulo, texto, boton] = useEntrada(4, { demora: 100, cada: 200 });
  const latido = useLatido(1600);
  return (
    <View style={[styles.pantalla, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, espacios.m) }]}>
      <View style={styles.cuerpo}>
        {/* Los cuernos detrás del título, como en el onboarding. */}
        <View>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: cuernos,
                transform: [{ scale: cuernos.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
              },
            ]}
          >
            <CuernosFondo
              ancho={anchoCuernos}
              style={{ top: -anchoCuernos * proporcionCuernos * 0.45, left: (width - anchoCuernos) / 2 - espacios.l }}
            />
          </Animated.View>
          <Animated.View
            style={{
              opacity: titulo.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
              transform: [{ scale: titulo.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) }],
            }}
          >
            <TextoConTextura tamano={52} numberOfLines={2} style={styles.anchoCompleto}>
              Te damos la bienvenida
            </TextoConTextura>
          </Animated.View>
        </View>
        <Animated.Text style={[styles.texto, subir(texto)]}>
          Ahora contanos un poco de vos: tu nombre, tu peso y tus objetivos. Con eso armamos tu plan. Es un minuto.
        </Animated.Text>
      </View>
      <Animated.View style={[styles.pie, subir(boton, 40)]}>
        <Animated.View style={[styles.filaBoton, latido]}>
          <Boton texto="Vamos" onPress={onSeguir} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function Boton({ texto, onPress }: { texto: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.botonSeguir, pressed && styles.presionado]}
      accessibilityRole="button"
    >
      <Text style={styles.textoSeguir}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  flex: { flex: 1 },
  // El botón principal se estira a lo ancho (flex: 1), así que lo que lo envuelve tiene que ser una fila.
  filaBoton: { flex: 1, flexDirection: 'row' },
  anchoCompleto: { alignSelf: 'stretch' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacios.l, gap: espacios.m },
  centrado: { alignSelf: 'center' },
  lema: { color: colores.textoSecundario, fontSize: 17, lineHeight: 24, textAlign: 'center' },
  filaArriba: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: espacios.m,
  },
  pasos: { flex: 1, flexDirection: 'row', gap: 6, marginRight: espacios.l },
  barraPaso: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colores.pista, overflow: 'hidden' },
  barraPasoLlena: { flex: 1, backgroundColor: colores.acento, transformOrigin: 'left' },
  textoSaltar: { color: colores.textoSecundario, fontSize: 15, fontWeight: '700' },
  cuerpo: { flex: 1, justifyContent: 'center', paddingHorizontal: espacios.l, gap: espacios.m },
  diapositiva: { flex: 1, justifyContent: 'center', paddingHorizontal: espacios.l, gap: espacios.m },
  circuloIcono: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: espacios.s,
  },
  texto: { color: colores.texto, fontSize: 17, lineHeight: 25 },
  nota: { color: colores.textoSecundario, fontSize: 15, lineHeight: 22 },
  dondeEsta: { paddingHorizontal: espacios.m, gap: espacios.s, marginBottom: espacios.m },
  etiquetaDonde: { color: colores.textoSecundario, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  barraPestanas: {
    flexDirection: 'row',
    backgroundColor: colores.tarjeta,
    borderRadius: radios.medio,
    paddingVertical: espacios.s,
  },
  resaltado: {
    position: 'absolute',
    top: espacios.xs,
    bottom: espacios.xs,
    left: 0,
    borderRadius: radios.chico,
    backgroundColor: colores.tarjetaElevada,
  },
  pestana: { flex: 1, alignItems: 'center', gap: 2 },
  nombrePestana: { color: colores.textoSecundario, fontSize: 11, fontWeight: '600' },
  nombrePestanaActual: { position: 'absolute', top: 0, left: 0, right: 0, color: colores.acento, textAlign: 'center' },
  pie: { flexDirection: 'row', gap: espacios.s, paddingHorizontal: espacios.m, paddingTop: espacios.s },
  botonAtras: {
    height: 56,
    paddingHorizontal: espacios.l,
    borderRadius: radios.pill,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoAtras: { color: colores.texto, fontSize: 16, fontWeight: '700' },
  botonSeguir: {
    flex: 1,
    height: 56,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presionado: { opacity: 0.85 },
  textoSeguir: { color: colores.texto, fontSize: 17, fontWeight: '800' },
});
