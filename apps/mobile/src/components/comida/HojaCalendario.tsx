import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  diaElegible,
  grillaMes,
  INICIALES_SEMANA,
  mesDe,
  nombreMes,
  puedeIrAMes,
  sumarMeses,
} from '../../lib/comida/calendario';
import { colores } from '../../theme/tema';

interface HojaCalendarioProps {
  abierta: boolean;
  dia: string; // el que se está mirando
  hoy: string;
  marcados: ReadonlySet<string>; // días con algo cargado: llevan un punto
  textoMarcado?: string; // para lectores de pantalla: ", con comidas"
  primerDia?: string; // el más viejo que se puede elegir (por defecto, lo que se guarda de comida)
  onElegir: (dia: string) => void;
  onCerrar: () => void;
}

// Elegir un día en un calendario de mes: hoy en rojo, un punto en los días con algo cargado, y sin días
// futuros ni más viejos que `primerDia`. Lo usan Comida y Peso.
export function HojaCalendario({
  abierta,
  dia,
  hoy,
  marcados,
  textoMarcado = 'con comidas',
  primerDia,
  onElegir,
  onCerrar,
}: HojaCalendarioProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={abierta} transparent animationType="slide" onRequestClose={onCerrar}>
      <Pressable style={styles.fondo} onPress={onCerrar} accessibilityLabel="Cerrar" />
      <View style={[styles.hoja, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.manija} />
        {/* key: al abrir, arranca en el mes del día que se está mirando. */}
        {abierta && (
          <Mes
            key={dia}
            dia={dia}
            hoy={hoy}
            marcados={marcados}
            textoMarcado={textoMarcado}
            primerDia={primerDia}
            onElegir={onElegir}
          />
        )}
      </View>
    </Modal>
  );
}

function Mes({
  dia,
  hoy,
  marcados,
  textoMarcado,
  primerDia,
  onElegir,
}: {
  dia: string;
  hoy: string;
  marcados: ReadonlySet<string>;
  textoMarcado: string;
  primerDia?: string;
  onElegir: (dia: string) => void;
}) {
  const [mes, setMes] = useState(mesDe(dia));
  const anterior = sumarMeses(mes, -1);
  const siguiente = sumarMeses(mes, 1);

  return (
    <View style={styles.contenido}>
      <View style={styles.encabezado}>
        <BotonMes
          icono="chevron-back"
          etiqueta="Mes anterior"
          mes={anterior}
          hoy={hoy}
          primerDia={primerDia}
          onIr={setMes}
        />
        <Text style={styles.titulo} accessibilityRole="header">
          {nombreMes(mes)}
        </Text>
        <BotonMes
          icono="chevron-forward"
          etiqueta="Mes siguiente"
          mes={siguiente}
          hoy={hoy}
          primerDia={primerDia}
          onIr={setMes}
        />
      </View>

      <View style={styles.semana}>
        {INICIALES_SEMANA.map((inicial, i) => (
          <Text key={i} style={styles.inicial}>
            {inicial}
          </Text>
        ))}
      </View>

      {grillaMes(mes).map((semana, i) => (
        <View key={i} style={styles.semana}>
          {semana.map((d, j) =>
            d === null ? (
              <View key={j} style={styles.celda} />
            ) : (
              <Celda
                key={d}
                dia={d}
                esHoy={d === hoy}
                elegido={d === dia}
                marcado={marcados.has(d)}
                textoMarcado={textoMarcado}
                habilitado={diaElegible(d, hoy, primerDia)}
                onPress={() => onElegir(d)}
              />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

function BotonMes({
  icono,
  etiqueta,
  mes,
  hoy,
  primerDia,
  onIr,
}: {
  icono: 'chevron-back' | 'chevron-forward';
  etiqueta: string;
  mes: string;
  hoy: string;
  primerDia?: string;
  onIr: (mes: string) => void;
}) {
  const habilitado = puedeIrAMes(mes, hoy, primerDia);
  return (
    <Pressable
      onPress={() => onIr(mes)}
      disabled={!habilitado}
      hitSlop={6}
      style={[styles.botonMes, !habilitado && styles.apagado]}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled: !habilitado }}
    >
      <Ionicons name={icono} size={18} color={colores.texto} />
    </Pressable>
  );
}

function Celda({
  dia,
  esHoy,
  elegido,
  marcado,
  textoMarcado,
  habilitado,
  onPress,
}: {
  dia: string;
  esHoy: boolean;
  elegido: boolean;
  marcado: boolean;
  textoMarcado: string;
  habilitado: boolean;
  onPress: () => void;
}) {
  const numero = Number(dia.slice(8));
  return (
    <Pressable
      onPress={onPress}
      disabled={!habilitado}
      style={styles.celda}
      accessibilityRole="button"
      accessibilityLabel={`${numero}${esHoy ? ', hoy' : ''}${marcado ? `, ${textoMarcado}` : ''}`}
      accessibilityState={{ disabled: !habilitado, selected: elegido }}
    >
      <View style={[styles.circulo, elegido && (esHoy ? styles.circuloHoy : styles.circuloElegido)]}>
        <Text
          style={[
            styles.numero,
            esHoy && styles.numeroHoy,
            elegido && (esHoy ? styles.numeroHoyElegido : styles.numeroElegido),
            !habilitado && styles.numeroApagado,
          ]}
        >
          {numero}
        </Text>
      </View>
      <View style={[styles.punto, marcado && habilitado && styles.puntoVisible]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  hoja: { backgroundColor: colores.tarjeta, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  manija: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#444', marginTop: 10 },
  contenido: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 4 },
  encabezado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  titulo: { color: colores.texto, fontSize: 19, fontWeight: '800' },
  botonMes: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colores.tarjetaElevada,
    alignItems: 'center',
    justifyContent: 'center',
  },
  apagado: { opacity: 0.35 },
  semana: { flexDirection: 'row' },
  inicial: {
    flex: 1,
    textAlign: 'center',
    color: colores.textoSecundario,
    fontSize: 12,
    fontWeight: '700',
    paddingVertical: 6,
  },
  celda: { flex: 1, alignItems: 'center', paddingVertical: 3, gap: 2, minHeight: 50 },
  circulo: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  circuloElegido: { backgroundColor: colores.texto },
  circuloHoy: { backgroundColor: colores.acento },
  numero: { color: colores.texto, fontSize: 16, fontWeight: '600' },
  numeroHoy: { color: colores.acento, fontWeight: '800' },
  numeroElegido: { color: colores.textoSobreAcento, fontWeight: '800' },
  numeroHoyElegido: { color: colores.texto },
  numeroApagado: { color: colores.textoSecundario, opacity: 0.4 },
  punto: { width: 5, height: 5, borderRadius: 3 },
  puntoVisible: { backgroundColor: colores.textoSecundario },
});
