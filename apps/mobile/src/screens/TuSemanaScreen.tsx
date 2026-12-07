import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCoachHabilitado } from '../hooks/useCoachHabilitado';
import { TarjetaIdea } from '../components/analisis/TarjetaIdea';
import { MetaAdaptativa } from '../components/perfil/MetaAdaptativa';
import { buscarEjercicioPorId } from '../data/ejercicios';
import { useComidas } from '../estado/Comidas';
import { useMedidas } from '../estado/Medidas';
import { usePerfilActual } from '../estado/Perfil';
import { useMetaAdaptativa } from '../hooks/useMetaAdaptativa';
import { useResumenSemana } from '../hooks/useResumenSemana';
import { cruzarEntrenoYProteina } from '../lib/analisis/entrenoComida';
import { detectarEstancamiento } from '../lib/analisis/estancamiento';
import { detectarRecomposicion } from '../lib/analisis/recomposicion';
import { lineasResumen, mensajeResumenCoach, semanaConDatos, textoRangoSemana } from '../lib/analisis/semana';
import { alimentosRecientes, restarDias } from '../lib/comida/diario';
import { fuerzaConPesoEstable, mejorasDeLaSemana } from '../lib/entreno/fuerza';
import { formatearKg } from '../lib/entreno/progresion';
import { colores, espacios, radios } from '../theme/tema';

// "Tu semana": la última semana terminada (lunes a domingo) comparada con la anterior. Son datos, sin notas
// de bien o mal; el coach los puede comentar si se le pide.
export function TuSemanaScreen({
  onVolver,
  onPreguntarCoach,
}: {
  onVolver: () => void;
  onPreguntarCoach: (borrador: string) => void; // abre el coach con el mensaje escrito, sin enviarlo
}) {
  const insets = useSafeAreaInsets();
  const { habilitado: coachHabilitado } = useCoachHabilitado();
  const { actual, anterior, datos } = useResumenSemana();
  const perfil = usePerfilActual();
  const { favoritos } = useComidas();
  const mejoras = useMemo(
    () => mejorasDeLaSemana(datos.sesiones, actual.desde, actual.hasta, restarDias),
    [datos.sesiones, actual.desde, actual.hasta],
  );
  const destacado = fuerzaConPesoEstable(mejoras, actual.cambioPesoKg);
  const { mediciones } = useMedidas();
  // Con el peso apagado en Perfil, tampoco (sale de comparar las medidas con el peso).
  const recomposicion = useMemo(
    () => (datos.pesos ? detectarRecomposicion(mediciones, datos.pesos, actual.hasta) : null),
    [mediciones, datos.pesos, actual.hasta],
  );
  const cruce = useMemo(
    () =>
      cruzarEntrenoYProteina(actual.hasta, datos.diario, datos.sesiones, {
        favoritos,
        recientes: alimentosRecientes(datos.diario),
      }),
    [actual.hasta, datos.diario, datos.sesiones, favoritos],
  );
  // Con el peso apagado en Perfil ("Peso en Tu semana"), datos.pesos es null: nada que salga del peso.
  const estancamiento = useMemo(
    () =>
      datos.pesos ? detectarEstancamiento(datos.pesos, actual.hasta, perfil.objetivoPeso, actual.pasosPromedio) : null,
    [datos.pesos, actual.hasta, actual.pasosPromedio, perfil.objetivoPeso],
  );
  const metaAdaptativa = useMetaAdaptativa();
  const conDatos = semanaConDatos(actual);
  const lineas = lineasResumen(actual, semanaConDatos(anterior) ? anterior : null);

  return (
    <View style={[styles.pantalla, { paddingTop: insets.top }]}>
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
        <View style={styles.flex}>
          <Text style={styles.titulo} accessibilityRole="header">
            Tu semana
          </Text>
          <Text style={styles.rango}>{textoRangoSemana(actual.desde, actual.hasta)}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + espacios.l }]}>
        {!conDatos ? (
          <View style={styles.tarjeta}>
            <Text style={styles.ayuda}>
              Todavía no hay datos de esa semana. Cuando cargues comidas, entrenes o camines, acá vas a ver el resumen.
            </Text>
          </View>
        ) : (
          <View style={styles.tarjeta}>
            {lineas.map((l, i) => (
              <View key={l.clave} style={[styles.linea, i > 0 && styles.separador]} accessible>
                <View style={styles.flex}>
                  <Text style={styles.etiqueta}>{l.etiqueta}</Text>
                  {l.comparacion && <Text style={styles.comparacion}>{l.comparacion}</Text>}
                </View>
                <Text style={styles.valor}>{l.valor}</Text>
              </View>
            ))}
          </View>
        )}

        {estancamiento && (
          <TarjetaIdea
            icono="analytics-outline"
            titulo="Tres semanas parecidas"
            texto={estancamiento.texto}
            opciones={estancamiento.opciones}
          />
        )}

        {mejoras.length > 0 && (
          <TarjetaIdea
            icono="barbell-outline"
            titulo="Tu fuerza"
            texto={`${destacado ? `${destacado} ` : ''}Los que más subieron (1RM estimado, contra las 4 semanas anteriores):`}
            opciones={mejoras.map(
              (m) =>
                `${buscarEjercicioPorId(m.ejercicioId)?.nombre ?? m.ejercicioId}: +${m.porcentaje} % (${formatearKg(m.antes)} → ${formatearKg(m.ahora)} kg)`,
            )}
          />
        )}

        {recomposicion && (
          <TarjetaIdea icono="body-outline" titulo="Medidas y peso" texto={recomposicion.texto} />
        )}

        {cruce && (
          <TarjetaIdea icono="nutrition-outline" titulo="Proteína y entreno" texto={cruce.texto} opciones={cruce.ideas} />
        )}

        {/* La meta que se ajusta sola, si está prendida y tiene algo para proponer esta semana */}
        {metaAdaptativa.pendiente && (
          <View style={styles.tarjeta}>
            <Text style={styles.subtitulo}>Tu meta de kcal</Text>
            <MetaAdaptativa estado={metaAdaptativa} conInterruptor={false} />
          </View>
        )}

        {conDatos && coachHabilitado && (
          <Pressable
            onPress={() => onPreguntarCoach(mensajeResumenCoach(actual, semanaConDatos(anterior) ? anterior : null))}
            style={({ pressed }) => [styles.botonCoach, pressed && styles.presionado]}
            accessibilityRole="button"
            accessibilityHint="Abre el coach con el resumen escrito, para que lo mandes"
          >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={colores.texto} />
            <Text style={styles.textoBotonCoach}>Pedirle al coach que lo comente</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  flex: { flex: 1 },
  presionado: { opacity: 0.8 },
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
  rango: { color: colores.textoSecundario, fontSize: 14, marginTop: 2 },
  contenido: { padding: espacios.m, gap: espacios.m },
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m + 4, gap: 4 },
  linea: { flexDirection: 'row', alignItems: 'center', gap: espacios.s, paddingVertical: 10 },
  separador: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colores.borde },
  etiqueta: { color: colores.texto, fontSize: 15, fontWeight: '700' },
  comparacion: { color: colores.textoSecundario, fontSize: 13, marginTop: 2 },
  valor: { color: colores.texto, fontSize: 18, fontWeight: '800' },
  ayuda: { color: colores.textoSecundario, fontSize: 14, lineHeight: 20 },
  subtitulo: { color: colores.texto, fontSize: 17, fontWeight: '800', marginBottom: 6 },
  botonCoach: {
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
  textoBotonCoach: { color: colores.texto, fontSize: 14, fontWeight: '700' },
});
