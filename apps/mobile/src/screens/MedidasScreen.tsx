import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SiluetaMedidas } from '../components/peso/SiluetaMedidas';
import { useCoachHabilitado } from '../hooks/useCoachHabilitado';
import { useMedidas } from '../estado/Medidas';
import { usePerfilActual } from '../estado/Perfil';
import { usePeso } from '../estado/Peso';
import { etiquetaDia } from '../lib/comida/diario';
import {
  ACLARACION_GRASA,
  CONSEJOS_MEDIR,
  leerCm,
  puntosDeMedida,
  textoAproximado,
  textoCm,
  textoProbable,
  validarMedidas,
  type ErroresMedidas,
  type MedicionCuerpo,
  type MedidasCuerpo,
} from '../lib/grasaCorporal';
import { detalleCandado } from '../lib/compras/compras';
import { mostrarGrasaFoto, textoRangoFoto, type EstimacionFoto } from '../lib/grasaFoto';
import { claveDia } from '../lib/pasosManuales';
import { resumenPeso, textoKg } from '../lib/peso';
import { colores, espacios, radios } from '../theme/tema';

type Textos = Partial<Record<keyof MedidasCuerpo, string>>;

// Medidas con cinta: dónde medir (ilustración y consejos), las medidas y la grasa corporal estimada (valor
// aproximado y rango probable), sin etiquetas ni colores de bien o mal. Se guarda cada medición; sin límite.
// Además de las medidas, la estimación usa la edad, la altura y el peso: la tendencia, o el del perfil.
// Con Premium y 18 años o más, también la estimación con foto (GrasaFotoScreen): se muestra junto a la de la
// cinta, como una estimación más.
export function MedidasScreen({ onVolver, onAbrirGrasaFoto }: { onVolver: () => void; onAbrirGrasaFoto: () => void }) {
  const insets = useSafeAreaInsets();
  const perfil = usePerfilActual();
  const { mediciones, anotar, borrar, estimacionesFoto, borrarFoto } = useMedidas();
  const { habilitado: premium, desbloquearDev, verPlanes } = useCoachHabilitado();
  const conFoto = mostrarGrasaFoto(perfil.edad);
  const ultimaFoto = conFoto ? estimacionesFoto[estimacionesFoto.length - 1] : undefined;
  const { pesos } = usePeso();
  const hoy = claveDia(new Date());
  const pesoKg = resumenPeso(pesos, hoy).tendencia ?? perfil.pesoKg;
  const puntos = puntosDeMedida(perfil.sexo);
  const [textos, setTextos] = useState<Textos>({});
  const [errores, setErrores] = useState<ErroresMedidas>({});
  const ultima = mediciones[mediciones.length - 1];
  const incompleto = puntos.some((p) => !textos[p.campo]?.trim());

  const calcular = () => {
    if (incompleto) return;
    const medidas: Partial<MedidasCuerpo> = {};
    for (const p of puntos) medidas[p.campo] = leerCm(textos[p.campo] ?? '') ?? Number.NaN;
    const encontrados = validarMedidas(perfil.sexo, perfil.alturaCm, medidas);
    setErrores(encontrados);
    if (Object.keys(encontrados).length > 0) return;
    Keyboard.dismiss();
    anotar(medidas as MedidasCuerpo, { sexo: perfil.sexo, alturaCm: perfil.alturaCm, edad: perfil.edad, pesoKg });
    setTextos({});
  };

  const confirmarBorrado = (m: MedicionCuerpo) =>
    Alert.alert(`¿Borrar la medición de ${etiquetaDia(m.dia, hoy)}?`, undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => borrar(m.id) },
    ]);

  const confirmarBorradoFoto = (e: EstimacionFoto) =>
    Alert.alert(`¿Borrar la estimación con foto de ${etiquetaDia(e.dia, hoy)}?`, undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => borrarFoto(e.id) },
    ]);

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
          Medidas
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + espacios.l }]}
        keyboardShouldPersistTaps="handled"
      >
        {ultima && (
          <View style={styles.tarjeta}>
            <Text style={styles.etiqueta}>Grasa corporal estimada</Text>
            <Text style={styles.resultado}>{textoAproximado(ultima.porcentaje)}</Text>
            <Text style={styles.probable}>{textoProbable(ultima.porcentaje, ultima.margen)}</Text>
            <Text style={[styles.ayuda, styles.separado]}>
              {etiquetaDia(ultima.dia, hoy)} · cintura {textoCm(ultima.cinturaCm)} cm
            </Text>
            <Text style={styles.ayuda}>{ACLARACION_GRASA}</Text>
            {ultimaFoto && (
              <Text style={[styles.ayuda, styles.separado]}>
                Con foto: {textoRangoFoto(ultimaFoto)} ({etiquetaDia(ultimaFoto.dia, hoy).toLowerCase()})
              </Text>
            )}
          </View>
        )}
        {!ultima && ultimaFoto && (
          <View style={styles.tarjeta}>
            <Text style={styles.etiqueta}>Grasa corporal estimada con foto</Text>
            <Text style={styles.resultadoFoto}>{textoRangoFoto(ultimaFoto)}</Text>
            <Text style={styles.ayuda}>{etiquetaDia(ultimaFoto.dia, hoy)} · estimación de la IA, aproximada</Text>
          </View>
        )}

        {conFoto &&
          (premium ? (
            <Pressable
              onPress={onAbrirGrasaFoto}
              style={({ pressed }) => [styles.tarjetaFoto, pressed && styles.presionado]}
              accessibilityRole="button"
            >
              <Ionicons name="camera-outline" size={22} color={colores.texto} />
              <View style={styles.flex}>
                <Text style={styles.nombrePunto}>Estimar con foto</Text>
                <Text style={styles.ayuda}>Dos fotos, de frente y de costado. No las guardamos.</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colores.textoSecundario} />
            </Pressable>
          ) : (
            <Pressable
              onPress={verPlanes ?? desbloquearDev ?? undefined}
              disabled={!verPlanes && !desbloquearDev}
              style={[styles.tarjetaFoto, styles.bloqueada]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !verPlanes && !desbloquearDev }}
            >
              <Ionicons name="camera-outline" size={22} color={colores.textoSecundario} />
              <View style={styles.flex}>
                <Text style={styles.nombrePunto}>Estimar con foto</Text>
                <Text style={styles.ayuda}>
                  {detalleCandado(!!verPlanes, !!desbloquearDev)}
                </Text>
              </View>
              <Text style={styles.premium}>PREMIUM</Text>
            </Pressable>
          ))}

        <View style={styles.tarjeta}>
          <Text style={styles.subtitulo}>Dónde medir</Text>
          <SiluetaMedidas sexo={perfil.sexo} />
          {puntos.map((p) => (
            <View key={p.numero} style={styles.punto}>
              <View style={styles.numero}>
                <Text style={styles.textoNumero}>{p.numero}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.nombrePunto}>{p.nombre}</Text>
                <Text style={styles.ayuda}>{p.donde}</Text>
              </View>
            </View>
          ))}
          <Text style={[styles.subtitulo, styles.separado]}>Para que sea parejo</Text>
          {CONSEJOS_MEDIR.map((c) => (
            <Text key={c} style={styles.consejo}>
              · {c}
            </Text>
          ))}
        </View>

        <View style={styles.tarjeta}>
          <Text style={styles.subtitulo}>Tus medidas</Text>
          {puntos.map((p) => (
            <View key={p.campo} style={styles.campoMedida}>
              <Text style={styles.etiquetaCampo}>
                {p.numero} · {p.nombre}
              </Text>
              <View style={styles.campo}>
                <TextInput
                  value={textos[p.campo] ?? ''}
                  onChangeText={(t) => {
                    setTextos((x) => ({ ...x, [p.campo]: t }));
                    setErrores({});
                  }}
                  keyboardType="decimal-pad"
                  placeholder="0,0"
                  placeholderTextColor={colores.textoSecundario}
                  style={styles.entrada}
                  accessibilityLabel={`${p.nombre} en centímetros`}
                />
                <Text style={styles.unidad}>cm</Text>
              </View>
              {errores[p.campo] && <Text style={styles.error}>{errores[p.campo]}</Text>}
            </View>
          ))}
          {errores.general && <Text style={styles.error}>{errores.general}</Text>}
          <Text style={styles.ayuda}>
            También se usan tu edad ({perfil.edad}), tu altura ({perfil.alturaCm} cm) y tu peso ({textoKg(pesoKg)} kg).
          </Text>
          <Pressable
            onPress={calcular}
            disabled={incompleto}
            style={({ pressed }) => [styles.boton, incompleto && styles.apagado, pressed && styles.presionado]}
            accessibilityRole="button"
            accessibilityState={{ disabled: incompleto }}
          >
            <Text style={styles.textoBoton}>Calcular y guardar</Text>
          </Pressable>
        </View>

        {mediciones.length > 0 && (
          <View style={styles.seccion}>
            <Text style={styles.tituloSeccion}>Mediciones</Text>
            <View style={styles.tarjetaLista}>
              {[...mediciones].reverse().map((m, i) => (
                <Pressable
                  key={m.id}
                  onLongPress={() => confirmarBorrado(m)}
                  style={[styles.filaMedicion, i > 0 && styles.separador]}
                  accessibilityHint="Mantené apretado para borrar"
                >
                  <View style={styles.flex}>
                    <Text style={styles.diaMedicion}>{etiquetaDia(m.dia, hoy)}</Text>
                    <Text style={styles.ayuda}>
                      Cintura {textoCm(m.cinturaCm)} · cuello {textoCm(m.cuelloCm)}
                      {m.caderaCm !== undefined ? ` · cadera ${textoCm(m.caderaCm)}` : ''} cm
                    </Text>
                  </View>
                  <Text style={styles.rangoMedicion}>{textoAproximado(m.porcentaje)}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.ayuda}>Mantené apretada una medición para borrarla.</Text>
          </View>
        )}

        {conFoto && estimacionesFoto.length > 0 && (
          <View style={styles.seccion}>
            <Text style={styles.tituloSeccion}>Estimaciones con foto</Text>
            <View style={styles.tarjetaLista}>
              {[...estimacionesFoto].reverse().map((e, i) => (
                <Pressable
                  key={e.id}
                  onLongPress={() => confirmarBorradoFoto(e)}
                  style={[styles.filaMedicion, i > 0 && styles.separador]}
                  accessibilityHint="Mantené apretado para borrar"
                >
                  <Text style={[styles.diaMedicion, styles.flex]}>{etiquetaDia(e.dia, hoy)}</Text>
                  <Text style={styles.rangoMedicion}>{textoRangoFoto(e)}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.ayuda}>Solo guardamos el rango y la fecha: las fotos, no.</Text>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  flex: { flex: 1 },
  presionado: { opacity: 0.8 },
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
  resultado: { color: colores.texto, fontSize: 44, fontWeight: '800' },
  resultadoFoto: { color: colores.texto, fontSize: 30, fontWeight: '800' },
  tarjetaFoto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacios.s + 4,
    backgroundColor: colores.tarjeta,
    borderRadius: radios.grande,
    padding: espacios.m,
  },
  bloqueada: { opacity: 0.8 },
  premium: { color: colores.oro, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  probable: { color: colores.textoSecundario, fontSize: 14 },
  subtitulo: { color: colores.texto, fontSize: 17, fontWeight: '800' },
  separado: { marginTop: espacios.s },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  punto: { flexDirection: 'row', alignItems: 'flex-start', gap: espacios.s + 4 },
  numero: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textoNumero: { color: colores.textoSobreAcento, fontSize: 13, fontWeight: '800' },
  nombrePunto: { color: colores.texto, fontSize: 15, fontWeight: '700' },
  consejo: { color: colores.textoSecundario, fontSize: 14, lineHeight: 21 },
  campoMedida: { gap: 6 },
  etiquetaCampo: { color: colores.texto, fontSize: 14, fontWeight: '700' },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colores.tarjetaElevada,
    borderRadius: radios.medio,
    paddingHorizontal: espacios.m,
    height: 50,
  },
  entrada: { flex: 1, color: colores.texto, fontSize: 20, fontWeight: '700', padding: 0 },
  unidad: { color: colores.textoSecundario, fontSize: 15, fontWeight: '700' },
  error: { color: colores.acentoSuave, fontSize: 13 },
  boton: {
    height: 52,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: espacios.s,
  },
  textoBoton: { color: colores.textoSobreAcento, fontSize: 16, fontWeight: '800' },
  seccion: { gap: espacios.s + 4, marginTop: espacios.s },
  tituloSeccion: { color: colores.texto, fontSize: 20, fontWeight: '800' },
  tarjetaLista: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, paddingHorizontal: espacios.m + 4 },
  filaMedicion: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: espacios.s },
  separador: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colores.borde },
  diaMedicion: { color: colores.texto, fontSize: 15 },
  rangoMedicion: { color: colores.texto, fontSize: 15, fontWeight: '800' },
});
