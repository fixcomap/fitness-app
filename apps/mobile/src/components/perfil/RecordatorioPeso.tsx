import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { programarRecordatorioPeso } from '../../lib/avisoPeso';
import {
  alternarDia,
  DIAS_RECORDATORIO,
  INICIAL_DIA,
  textoHora,
  textoRecordatorio,
  type RecordatorioPeso as Recordatorio,
} from '../../lib/recordatorioPeso';
import { colores, espacios, radios } from '../../theme/tema';

const SIN_PERMISO = 'Para recibirlo, permití las notificaciones de la app en Ajustes.';
const NOMBRE_DIA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

interface RecordatorioPesoProps {
  recordatorio: Recordatorio;
  onCambiar: (recordatorio: Recordatorio) => void; // lo guarda
  // Para reusarlo en otro recordatorio (el de "Tu semana", los lunes): título, ayuda apagado, cómo se programa
  // y si se eligen los días (sin días: sólo la hora).
  titulo?: string;
  ayudaApagado?: string;
  programar?: (recordatorio: Recordatorio) => Promise<boolean>;
  conDias?: boolean;
}

// "Recordarme pesarme": apagado por defecto. Prendido, se eligen los días y la hora. El permiso de
// notificaciones se pide recién al prenderlo; si no se da, vuelve a apagado y se explica cómo darlo.
export function RecordatorioPeso({
  recordatorio,
  onCambiar,
  titulo = 'Recordarme pesarme',
  ayudaApagado = 'Un aviso los días que elijas, sin insistir.',
  programar = programarRecordatorioPeso,
  conDias = true,
}: RecordatorioPesoProps) {
  const [aviso, setAviso] = useState<string | null>(null);
  const [eligiendoHora, setEligiendoHora] = useState<Date | null>(null); // iOS: el selector abierto

  const aplicar = async (nuevo: Recordatorio) => {
    onCambiar(nuevo);
    setAviso(null);
    const programado = await programar(nuevo);
    if (!programado && nuevo.activo) {
      onCambiar({ ...nuevo, activo: false });
      setAviso(SIN_PERMISO);
    }
  };

  const horaComoFecha = () => {
    const fecha = new Date();
    fecha.setHours(recordatorio.hora, recordatorio.minuto, 0, 0);
    return fecha;
  };
  const fijarHora = (fecha: Date) => aplicar({ ...recordatorio, hora: fecha.getHours(), minuto: fecha.getMinutes() });
  const abrirHora = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: horaComoFecha(),
        mode: 'time',
        is24Hour: true,
        onValueChange: (_evento, fecha) => fijarHora(fecha),
      });
      return;
    }
    setEligiendoHora(horaComoFecha());
  };

  return (
    <View style={styles.contenedor}>
      <View style={styles.fila}>
        <View style={styles.flex}>
          <Text style={styles.titulo}>{titulo}</Text>
          <Text style={styles.ayuda}>{recordatorio.activo ? textoRecordatorio(recordatorio) : ayudaApagado}</Text>
        </View>
        <Switch
          value={recordatorio.activo}
          onValueChange={(activo) => aplicar({ ...recordatorio, activo })}
          trackColor={{ false: colores.tarjetaElevada, true: colores.acento }}
          accessibilityLabel={titulo}
        />
      </View>

      {aviso && <Text style={styles.aviso}>{aviso}</Text>}

      {recordatorio.activo && (
        <>
          {conDias && (
          <View style={styles.dias}>
            {DIAS_RECORDATORIO.map((dia) => {
              const activo = recordatorio.dias.includes(dia);
              return (
                <Pressable
                  key={dia}
                  onPress={() => aplicar(alternarDia(recordatorio, dia))}
                  style={[styles.dia, activo && styles.diaActivo]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: activo }}
                  accessibilityLabel={NOMBRE_DIA[dia - 1]}
                >
                  <Text style={[styles.textoDia, activo && styles.textoDiaActivo]}>{INICIAL_DIA[dia]}</Text>
                </Pressable>
              );
            })}
          </View>
          )}
          <Pressable onPress={abrirHora} style={styles.fila} accessibilityRole="button" accessibilityLabel="Cambiar la hora">
            <Text style={[styles.flex, styles.etiqueta]}>Hora</Text>
            <Text style={styles.hora}>{textoHora(recordatorio.hora, recordatorio.minuto)}</Text>
          </Pressable>
          {eligiendoHora && (
            <View style={styles.panelHora}>
              <DateTimePicker
                value={eligiendoHora}
                mode="time"
                display="spinner"
                locale="es-AR"
                themeVariant="dark"
                onValueChange={(_evento, fecha) => setEligiendoHora(fecha)}
              />
              <View style={styles.accionesHora}>
                <Pressable onPress={() => setEligiendoHora(null)} hitSlop={8} accessibilityRole="button">
                  <Text style={styles.cancelar}>Cancelar</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    fijarHora(eligiendoHora);
                    setEligiendoHora(null);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                >
                  <Text style={styles.listo}>Listo</Text>
                </Pressable>
              </View>
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { gap: espacios.m },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacios.s },
  flex: { flex: 1 },
  titulo: { color: colores.texto, fontSize: 16, fontWeight: '700', marginBottom: 2 },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  aviso: { color: colores.acentoSuave, fontSize: 13, lineHeight: 19 },
  dias: { flexDirection: 'row', justifyContent: 'space-between' },
  dia: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colores.tarjetaElevada,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diaActivo: { backgroundColor: colores.acento },
  textoDia: { color: colores.textoSecundario, fontSize: 14, fontWeight: '800' },
  textoDiaActivo: { color: colores.textoSobreAcento },
  etiqueta: { color: colores.textoSecundario, fontSize: 15 },
  hora: { color: colores.texto, fontSize: 17, fontWeight: '800' },
  panelHora: { backgroundColor: colores.tarjetaElevada, borderRadius: radios.medio, padding: espacios.s },
  accionesHora: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: espacios.m, paddingBottom: 4 },
  cancelar: { color: colores.textoSecundario, fontSize: 15, fontWeight: '700' },
  listo: { color: colores.acento, fontSize: 15, fontWeight: '800' },
});
