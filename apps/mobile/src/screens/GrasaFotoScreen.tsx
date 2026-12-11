// Grasa corporal con foto (Premium, solo mayores de 18): primero una pantalla clara de cómo sacar las fotos,
// después la de frente y la de costado con la cámara, y la IA estima un rango (POST /cuerpo/grasa). Las fotos
// viven solo en la memoria de esta pantalla mientras se mandan: los archivos de la cámara se borran enseguida.
// Se guarda solo el rango y la fecha. Tono neutral: sin "bien" ni "mal".
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvisoIa } from '../components/AvisoIa';
import { useMedidas } from '../estado/Medidas';
import { usePerfilActual } from '../estado/Perfil';
import { leerIdDispositivo } from '../lib/almacenamiento';
import { crearClienteApi } from '../lib/api';
import {
  ACLARACION_GRASA_FOTO,
  errorGrasaFoto,
  LIMITE_GRASA_FOTO_MES,
  mostrarGrasaFoto,
  PASOS_FOTO_GRASA,
  textoRangoFoto,
  usadasEnElMes,
  type RangoGrasaFoto,
} from '../lib/grasaFoto';
import { fotoParaGrasa } from '../lib/grasaFotoNativo';
import { claveDia } from '../lib/pasosManuales';
import { colores, espacios, radios } from '../theme/tema';
import { identidadCompras } from '../lib/compras/identidad';

type Fase =
  | { fase: 'antes'; aviso: string | null }
  | { fase: 'costado'; frente: string; aviso: string | null } // la de frente ya está (en base64, en memoria)
  | { fase: 'estimando' }
  | { fase: 'listo'; rango: RangoGrasaFoto };

const SIN_CAMARA = 'Para sacar las fotos, permití el acceso a la cámara en Ajustes.';

export function GrasaFotoScreen({ onVolver }: { onVolver: () => void }) {
  const insets = useSafeAreaInsets();
  const perfil = usePerfilActual();
  const { estimacionesFoto, anotarFoto } = useMedidas();
  const cliente = useMemo(() => crearClienteApi({ dispositivo: leerIdDispositivo, compras: identidadCompras }), []);
  const [estado, setEstado] = useState<Fase>({ fase: 'antes', aviso: null });
  const pedido = useRef<AbortController | null>(null);
  const hoy = claveDia(new Date());
  const quedan = Math.max(0, LIMITE_GRASA_FOTO_MES - usadasEnElMes(estimacionesFoto, hoy));

  useEffect(() => () => pedido.current?.abort(), []);

  // Por si se llega con una edad de menos de 18 (no debería: la opción no aparece).
  if (!mostrarGrasaFoto(perfil.edad)) {
    return (
      <View style={[styles.pantalla, { paddingTop: insets.top }]}>
        <Encabezado onVolver={onVolver} />
        <Text style={[styles.texto, styles.margen]}>La estimación con foto es solo para mayores de 18 años.</Text>
      </View>
    );
  }

  // Saca una foto con la cámara y la devuelve achicada en base64 (el archivo se borra). null si la cancela.
  const sacar = async (): Promise<string | null | 'sin-permiso'> => {
    const permiso = await ImagePicker.requestCameraPermissionsAsync();
    if (!permiso.granted) return 'sin-permiso';
    const resultado = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1, exif: false });
    const asset = resultado.canceled ? null : resultado.assets[0];
    if (!asset) return null;
    return fotoParaGrasa(asset.uri, asset.width, asset.height);
  };

  const sacarFrente = async () => {
    try {
      const frente = await sacar();
      if (frente === 'sin-permiso') return setEstado({ fase: 'antes', aviso: SIN_CAMARA });
      if (frente) setEstado({ fase: 'costado', frente, aviso: null });
    } catch {
      setEstado({ fase: 'antes', aviso: 'No pudimos usar esa foto. Probá sacarla de nuevo.' });
    }
  };

  const sacarCostado = async (frente: string) => {
    let costado: string | null | 'sin-permiso';
    try {
      costado = await sacar();
    } catch {
      return setEstado({ fase: 'costado', frente, aviso: 'No pudimos usar esa foto. Probá sacarla de nuevo.' });
    }
    if (costado === 'sin-permiso') return setEstado({ fase: 'costado', frente, aviso: SIN_CAMARA });
    if (!costado) return;
    pedido.current?.abort();
    const control = new AbortController();
    pedido.current = control;
    setEstado({ fase: 'estimando' });
    try {
      const rango = await cliente.grasaFoto({ frente, costado }, control.signal);
      if (control.signal.aborted) return;
      anotarFoto(rango);
      setEstado({ fase: 'listo', rango });
    } catch (e) {
      if (control.signal.aborted) return;
      // Las fotos se descartan también si falla: se vuelve a empezar.
      setEstado({ fase: 'antes', aviso: errorGrasaFoto(e) });
    }
  };

  return (
    <View style={[styles.pantalla, { paddingTop: insets.top }]}>
      <Encabezado onVolver={onVolver} />
      <ScrollView contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + espacios.l }]}>
        {estado.fase === 'antes' && (
          <>
            <Text style={styles.texto}>
              La IA mira dos fotos tuyas y estima un rango de grasa corporal. Antes de sacarlas:
            </Text>
            <View style={styles.tarjeta}>
              {PASOS_FOTO_GRASA.map((p) => (
                <View key={p.texto} style={styles.paso}>
                  <Ionicons name={p.icono} size={22} color={colores.texto} />
                  <Text style={styles.textoPaso}>{p.texto}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.ayuda}>
              Es solo para mayores de 18 años. Podés hacerla {LIMITE_GRASA_FOTO_MES} veces por mes
              {quedan < LIMITE_GRASA_FOTO_MES ? ` (te quedan ${quedan} este mes)` : ''}.
            </Text>
            {estado.aviso && (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {estado.aviso}
              </Text>
            )}
            <Boton icono="camera" texto="Sacar la foto de frente" onPress={sacarFrente} />
          </>
        )}

        {estado.fase === 'costado' && (
          <>
            <View style={styles.listoFrente}>
              <Ionicons name="checkmark-circle" size={22} color={colores.texto} />
              <Text style={styles.textoPaso}>Foto de frente lista.</Text>
            </View>
            <Text style={styles.texto}>
              Ahora una de costado: parado derecho, con los brazos sueltos o cruzados adelante, y el torso entero en la foto.
            </Text>
            {estado.aviso && (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {estado.aviso}
              </Text>
            )}
            <Boton icono="camera" texto="Sacar la foto de costado" onPress={() => sacarCostado(estado.frente)} />
            <Pressable
              onPress={() => setEstado({ fase: 'antes', aviso: null })}
              style={({ pressed }) => [styles.secundario, pressed && styles.presionado]}
              accessibilityRole="button"
            >
              <Text style={styles.textoSecundario}>Empezar de nuevo</Text>
            </Pressable>
          </>
        )}

        {estado.fase === 'estimando' && (
          <View style={styles.centro}>
            <ActivityIndicator color={colores.acento} size="large" />
            <Text style={styles.texto} accessibilityLiveRegion="polite">
              Estimando…
            </Text>
          </View>
        )}

        {estado.fase === 'listo' && (
          <>
            <View style={styles.tarjeta}>
              <Text style={styles.etiqueta}>Grasa corporal estimada con foto</Text>
              <Text style={styles.resultado} accessibilityLiveRegion="polite">
                {textoRangoFoto(estado.rango)}
              </Text>
              <Text style={styles.ayuda}>{ACLARACION_GRASA_FOTO}</Text>
              <Text style={styles.ayuda}>Las fotos ya se borraron del celu. Guardamos solo este rango y la fecha.</Text>
            </View>
            <AvisoIa texto="Estimado con IA: tomalo como una referencia más, junto con la cinta." />
            <Boton icono="checkmark" texto="Listo" onPress={onVolver} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Encabezado({ onVolver }: { onVolver: () => void }) {
  return (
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
        Grasa con foto
      </Text>
    </View>
  );
}

function Boton({ icono, texto, onPress }: { icono: 'camera' | 'checkmark'; texto: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
      accessibilityRole="button"
    >
      <Ionicons name={icono} size={20} color={colores.textoSobreAcento} />
      <Text style={styles.textoBoton}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  margen: { paddingHorizontal: espacios.m },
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
  contenido: { padding: espacios.m, gap: espacios.m },
  texto: { color: colores.texto, fontSize: 16, lineHeight: 23 },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  error: { color: colores.acentoSuave, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m + 4, gap: espacios.m },
  paso: { flexDirection: 'row', alignItems: 'flex-start', gap: espacios.s + 4 },
  textoPaso: { flex: 1, color: colores.texto, fontSize: 15, lineHeight: 22 },
  listoFrente: { flexDirection: 'row', alignItems: 'center', gap: espacios.s },
  etiqueta: { color: colores.textoSecundario, fontSize: 13, fontWeight: '700' },
  resultado: { color: colores.texto, fontSize: 34, fontWeight: '800' },
  centro: { alignItems: 'center', gap: espacios.m, paddingVertical: espacios.l * 2 },
  boton: {
    height: 56,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  textoBoton: { color: colores.textoSobreAcento, fontSize: 17, fontWeight: '800' },
  secundario: { height: 48, alignItems: 'center', justifyContent: 'center' },
  textoSecundario: { color: colores.textoSecundario, fontSize: 15, fontWeight: '700' },
});
