// "¿Traer tus datos?": aparece al entrar con una cuenta que ya tiene copia en la nube (ver estado/Copia.tsx).
// Juntar, reemplazar (con confirmación) o "Ahora no", que se puede retomar desde la pantalla Cuenta.
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useCopia } from '../../estado/Copia';
import { decisionDe, pideConfirmar, TEXTOS_TRAER as T, type OpcionTraer } from '../../lib/copia/traer';
import { colores, espacios, radios } from '../../theme/tema';

const OPCIONES: OpcionTraer[] = ['juntar', 'reemplazar', 'ahoraNo'];

export function TraerDatos() {
  const { mostrarPregunta, copiando, error, decidir, posponer } = useCopia();
  const [eligiendo, setEligiendo] = useState(false);
  const ocupado = eligiendo || copiando;

  const hacer = async (opcion: OpcionTraer) => {
    const decision = decisionDe(opcion);
    if (!decision) return posponer();
    setEligiendo(true);
    try {
      await decidir(decision);
    } catch {
      // El error queda en useCopia y se muestra abajo.
    } finally {
      setEligiendo(false);
    }
  };

  const elegir = (opcion: OpcionTraer) => {
    if (!pideConfirmar(opcion)) return void hacer(opcion);
    Alert.alert(T.confirmarReemplazo.titulo, T.confirmarReemplazo.detalle, [
      { text: 'Cancelar', style: 'cancel' },
      { text: T.confirmarReemplazo.boton, style: 'destructive', onPress: () => void hacer(opcion) },
    ]);
  };

  return (
    <Modal visible={mostrarPregunta} transparent animationType="fade" onRequestClose={posponer}>
      <View style={styles.fondo}>
        <View style={styles.hoja} accessibilityViewIsModal>
          <Text style={styles.titulo} accessibilityRole="header">
            {T.titulo}
          </Text>
          <Text style={styles.detalle}>{T.detalle}</Text>
          {OPCIONES.map((opcion, i) => (
            <Pressable
              key={opcion}
              onPress={() => elegir(opcion)}
              disabled={ocupado}
              style={({ pressed }) => [styles.opcion, i === 0 && styles.recomendada, (pressed || ocupado) && styles.presionado]}
              accessibilityRole="button"
              accessibilityState={{ disabled: ocupado }}
              accessibilityHint={T.opciones[opcion].ayuda}
            >
              <Text style={[styles.textoOpcion, i === 0 && styles.textoRecomendada]}>{T.opciones[opcion].texto}</Text>
              <Text style={[styles.ayuda, i === 0 && styles.ayudaRecomendada]}>{T.opciones[opcion].ayuda}</Text>
            </Pressable>
          ))}
          {ocupado && <ActivityIndicator color={colores.acento} style={styles.cargando} />}
          {error && !ocupado && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: espacios.m },
  hoja: { backgroundColor: colores.tarjeta, borderRadius: radios.grande, padding: espacios.m + 4, gap: espacios.s + 4 },
  titulo: { color: colores.texto, fontSize: 22, fontWeight: '800' },
  detalle: { color: colores.textoSecundario, fontSize: 14, lineHeight: 20, marginBottom: espacios.s },
  opcion: { borderRadius: radios.grande, padding: espacios.m, backgroundColor: colores.fondo },
  recomendada: { backgroundColor: colores.acento },
  presionado: { opacity: 0.85 },
  textoOpcion: { color: colores.texto, fontSize: 16, fontWeight: '800' },
  textoRecomendada: { color: colores.fondo },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 18, marginTop: 2 },
  ayudaRecomendada: { color: colores.fondo },
  cargando: { marginTop: espacios.s },
  error: { color: colores.acentoSuave, fontSize: 13, lineHeight: 19 },
});
