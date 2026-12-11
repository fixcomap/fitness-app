// "Sacale foto a la tabla nutricional", dentro de "Crear alimento": la foto se achica en el celu, la lee la IA
// (POST /comida/tabla) y los valores cada 100 se pasan al formulario para revisarlos. Premium, como la foto del
// plato, y con el mismo límite diario. La foto no se guarda: solo se manda.
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AvisoIa, AVISO_TABLA } from '../AvisoIa';
import { ReportarRespuesta } from '../ReportarRespuesta';
import { leerIdDispositivo } from '../../lib/almacenamiento';
import { crearClienteApi } from '../../lib/api';
import { prepararFoto } from '../../lib/comida/jpegFoto';
import { detalleCandado } from '../../lib/compras/compras';
import { errorTabla, SIN_TABLA, textoLeido, type TablaFoto } from '../../lib/comida/tablaFoto';
import { contenidoTabla } from '../../lib/reporte';
import { colores, radios } from '../../theme/tema';
import { identidadCompras } from '../../lib/compras/identidad';

type Estado =
  | { fase: 'elegir'; aviso: string | null } // aviso: por qué no se pudo (permiso, foto ilegible, error de la API)
  | { fase: 'leyendo' }
  | { fase: 'leida'; texto: string; tabla: TablaFoto }; // tabla: lo que leyó la IA, para "Reportar respuesta"

interface FotoTablaProps {
  habilitada: boolean; // Premium (o el desbloqueo de desarrollo), como la foto del plato
  onDesbloquearDev: (() => void) | null; // solo en desarrollo
  onVerPlanes?: (() => void) | null; // el paywall (null si este build no tiene compras)
  abrirCamara?: boolean; // se llegó tocando "Sacale foto a la tabla nutricional": abre la cámara de una
  onLeida: (tabla: TablaFoto) => void;
}

export function FotoTabla({ habilitada, onDesbloquearDev, onVerPlanes = null, abrirCamara = false, onLeida }: FotoTablaProps) {
  const cliente = useMemo(() => crearClienteApi({ dispositivo: leerIdDispositivo, compras: identidadCompras }), []);
  const [estado, setEstado] = useState<Estado>({ fase: 'elegir', aviso: null });
  const pedido = useRef<AbortController | null>(null);

  // Si se va de la pantalla mientras lee, se corta el pedido.
  useEffect(() => () => pedido.current?.abort(), []);

  const elegir = async (origen: 'camara' | 'galeria') => {
    const opciones: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
    let resultado: ImagePicker.ImagePickerResult;
    if (origen === 'camara') {
      const permiso = await ImagePicker.requestCameraPermissionsAsync();
      if (!permiso.granted) {
        return setEstado({ fase: 'elegir', aviso: 'Para sacar la foto, permití el acceso a la cámara en Ajustes.' });
      }
      resultado = await ImagePicker.launchCameraAsync(opciones);
    } else {
      resultado = await ImagePicker.launchImageLibraryAsync(opciones);
    }
    const asset = resultado.canceled ? null : resultado.assets[0];
    if (!asset) return;

    pedido.current?.abort();
    const control = new AbortController();
    pedido.current = control;
    setEstado({ fase: 'leyendo' });
    try {
      const foto = await prepararFoto(asset.uri, asset.width, asset.height);
      const tabla = await cliente.tablaNutricional(foto.jpeg, control.signal);
      if (control.signal.aborted) return;
      if (!tabla) return setEstado({ fase: 'elegir', aviso: SIN_TABLA });
      onLeida(tabla);
      setEstado({ fase: 'leida', texto: textoLeido(tabla), tabla });
    } catch (e) {
      if (control.signal.aborted) return;
      setEstado({ fase: 'elegir', aviso: errorTabla(e) });
    }
  };

  // Una sola vez al entrar, si se vino a sacar la foto.
  const abierta = useRef(false);
  useEffect(() => {
    if (!abrirCamara || !habilitada || abierta.current) return;
    abierta.current = true;
    void elegir('camara');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al entrar
  }, [abrirCamara, habilitada]);

  if (!habilitada) {
    return (
      <Pressable
        onPress={onVerPlanes ?? onDesbloquearDev ?? undefined}
        disabled={!onVerPlanes && !onDesbloquearDev}
        style={[styles.tarjeta, styles.bloqueada]}
        accessibilityRole="button"
        accessibilityState={{ disabled: !onVerPlanes && !onDesbloquearDev }}
      >
        <Ionicons name="camera-outline" size={22} color={colores.textoSecundario} />
        <View style={styles.flex}>
          <Text style={styles.titulo}>Sacale foto a la tabla nutricional</Text>
          <Text style={styles.texto}>
            {detalleCandado(!!onVerPlanes, !!onDesbloquearDev)}
          </Text>
        </View>
        <Text style={styles.premium}>PREMIUM</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.tarjeta}>
      <View style={styles.flex}>
        <Text style={styles.titulo}>Sacale foto a la tabla nutricional</Text>
        {estado.fase === 'elegir' && (
          <Text style={styles.texto}>Leemos la etiqueta y completamos los valores. Después los revisás.</Text>
        )}
        {estado.fase === 'leida' && (
          <Text style={styles.texto} accessibilityLiveRegion="polite">
            {estado.texto}
          </Text>
        )}
        {estado.fase === 'elegir' && estado.aviso && (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {estado.aviso}
          </Text>
        )}
        {estado.fase === 'leyendo' ? (
          <View style={styles.leyendo}>
            <ActivityIndicator color={colores.acento} />
            <Text style={styles.texto} accessibilityLiveRegion="polite">
              Leyendo la tabla…
            </Text>
          </View>
        ) : (
          <View style={styles.botones}>
            <Boton icono="camera" texto={estado.fase === 'leida' ? 'Otra foto' : 'Sacar foto'} onPress={() => elegir('camara')} />
            <Boton icono="images-outline" texto="Galería" onPress={() => elegir('galeria')} />
          </View>
        )}
        <AvisoIa texto={AVISO_TABLA} />
        {estado.fase === 'leida' && (
          <ReportarRespuesta origen="tabla" contenido={() => contenidoTabla(estado.tabla)} />
        )}
      </View>
    </View>
  );
}

function Boton({
  icono,
  texto,
  onPress,
}: {
  icono: 'camera' | 'images-outline';
  texto: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
      accessibilityRole="button"
    >
      <Ionicons name={icono} size={18} color={colores.texto} />
      <Text style={styles.textoBoton}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 8 },
  tarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colores.tarjeta,
    borderRadius: radios.grande,
    padding: 16,
  },
  bloqueada: { opacity: 0.8 },
  titulo: { color: colores.texto, fontSize: 16, fontWeight: '800' },
  texto: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  error: { color: colores.acentoSuave, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  premium: { color: colores.oro, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  leyendo: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  botones: { flexDirection: 'row', gap: 10 },
  boton: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radios.pill,
    backgroundColor: colores.tarjetaElevada,
  },
  presionado: { opacity: 0.85 },
  textoBoton: { color: colores.texto, fontSize: 15, fontWeight: '700' },
});
