import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { BaseLocal } from '../../lib/coach/alimentoDeAccion';
import {
  alternarExtra,
  cambiarExtra,
  cantidadAlCambiarMedida,
  cantidadesDe,
  caseraDe,
  CHIPS_EXTRA,
  chipsDetectados,
  eleccionDe,
  MEDIDA_INICIAL,
  medidasDe,
  NOMBRE_CHIP,
  quitarExtras,
  SALSAS,
  tieneExtra,
  type ChipExtra,
  type Medida,
  type OpcionExtra,
} from '../../lib/comida/extrasFoto';
import type { ItemResultado } from '../../lib/comida/fotoIa';
import { colores, radios } from '../../theme/tema';

const ORDEN: readonly OpcionExtra[] = ['aceite', 'manteca', 'mayonesa', ...SALSAS];
const NOMBRE_MEDIDA: Record<Medida, string> = { cucharadita: 'Cucharadita', cucharada: 'Cucharada', ml: 'ml' };

// "5 ml"; "1 cucharada", "2 cucharadas".
const textoCantidad = (medida: Medida, n: number) =>
  medida === 'ml' ? `${n} ml` : `${n} ${medida}${n === 1 ? '' : 's'}`;

interface TarjetaExtrasFotoProps {
  items: ItemResultado[];
  base: BaseLocal;
  onCambiarItems: (items: ItemResultado[]) => void;
}

// "¿Tenía algo de esto?": aceite, manteca, mayonesa o salsa que la foto no ve. Cada elección es un ítem
// más del resultado (arriba, editable como los demás). No se ofrece lo que la IA ya encontró.
export function TarjetaExtrasFoto({ items, base, onCambiarItems }: TarjetaExtrasFotoProps) {
  const [nada, setNada] = useState(false);
  const [salsaAbierta, setSalsaAbierta] = useState(false);
  const detectados = chipsDetectados(items);
  const chips = CHIPS_EXTRA.filter((c) => !detectados.has(c));
  if (chips.length === 0) return null;

  const haySalsa = SALSAS.some((s) => tieneExtra(items, s));
  const activo = (chip: ChipExtra) =>
    chip === 'salsa' ? salsaAbierta || haySalsa : tieneExtra(items, chip as OpcionExtra);

  const tocarChip = (chip: ChipExtra) => {
    setNada(false);
    if (chip !== 'salsa') return onCambiarItems(alternarExtra(items, chip as OpcionExtra, base));
    // Salsa abre las opciones; al cerrarla se sacan las salsas elegidas.
    if (activo('salsa')) {
      setSalsaAbierta(false);
      onCambiarItems(quitarExtras(items, SALSAS));
    } else setSalsaAbierta(true);
  };

  const tocarNada = () => {
    setNada((n) => !n);
    setSalsaAbierta(false);
    onCambiarItems(quitarExtras(items));
  };

  const elegidas = ORDEN.filter((o) => tieneExtra(items, o));

  return (
    <View style={styles.tarjeta}>
      <Text style={styles.titulo}>¿Tenía algo de esto?</Text>
      <Text style={styles.ayuda}>En la foto casi no se ve, pero suma. Podés elegir más de uno.</Text>

      <View style={styles.chips}>
        {chips.map((chip) => (
          <Chip key={chip} texto={NOMBRE_CHIP[chip]} activo={activo(chip)} onPress={() => tocarChip(chip)} />
        ))}
        <Chip texto="Nada" activo={nada} onPress={tocarNada} />
      </View>

      {chips.includes('salsa') && (salsaAbierta || haySalsa) && (
        <View style={styles.chips}>
          {SALSAS.map((s) => (
            <Chip
              key={s}
              texto={caseraDe(s, base.caseras).nombre}
              activo={tieneExtra(items, s)}
              chico
              onPress={() => {
                setNada(false);
                onCambiarItems(alternarExtra(items, s, base));
              }}
            />
          ))}
        </View>
      )}

      {elegidas.map((opcion) => {
        const item = items.find((i) => i.extra === opcion)!;
        const eleccion = eleccionDe(item);
        const medida = eleccion?.medida ?? MEDIDA_INICIAL;
        const cambiar = (medida: Medida, cantidad: number) =>
          onCambiarItems(cambiarExtra(items, opcion, medida, cantidad, base));
        return (
          <View key={opcion} style={styles.eleccion}>
            <Text style={styles.nombre}>{item.alimento.nombre}</Text>
            <View style={styles.fila} accessibilityRole="radiogroup">
              {medidasDe(opcion).map((m) => (
                <Chip
                  key={m}
                  texto={NOMBRE_MEDIDA[m]}
                  activo={eleccion?.medida === m}
                  chico
                  radio
                  etiqueta={m === 'ml' ? 'Mililitros' : undefined}
                  onPress={() => cambiar(m, cantidadAlCambiarMedida(m, eleccion?.cantidad))}
                />
              ))}
            </View>
            <View style={styles.fila} accessibilityRole="radiogroup">
              {cantidadesDe(medida).map((n) => (
                <Chip
                  key={n}
                  texto={medida === 'ml' ? `${n} ml` : String(n)}
                  activo={eleccion?.cantidad === n}
                  chico
                  radio
                  etiqueta={textoCantidad(medida, n)}
                  onPress={() => cambiar(medida, n)}
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Chip({
  texto,
  activo,
  chico = false,
  radio = false,
  etiqueta,
  onPress,
}: {
  texto: string;
  activo: boolean;
  chico?: boolean;
  radio?: boolean; // de una sola elección (medida y cantidad); si no, se prende y se apaga
  etiqueta?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        chico && styles.chipChico,
        activo && styles.chipActivo,
        pressed && styles.presionado,
      ]}
      accessibilityRole={radio ? 'radio' : 'checkbox'}
      accessibilityState={radio ? { selected: activo } : { checked: activo }}
      accessibilityLabel={etiqueta}
    >
      <Text style={[styles.textoChip, activo && styles.textoChipActivo]}>{texto}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tarjeta: { backgroundColor: colores.tarjeta, borderRadius: radios.medio, padding: 16, gap: 12 },
  titulo: { color: colores.texto, fontSize: 17, fontWeight: '800' },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 18, marginTop: -6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fila: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    height: 38,
    borderRadius: radios.pill,
    backgroundColor: colores.tarjetaElevada,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipChico: { height: 34, paddingHorizontal: 12 },
  chipActivo: { backgroundColor: colores.acento },
  textoChip: { color: colores.textoSecundario, fontSize: 14, fontWeight: '700' },
  textoChipActivo: { color: colores.texto },
  presionado: { opacity: 0.7 },
  eleccion: {
    gap: 8,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colores.borde,
  },
  nombre: { color: colores.texto, fontSize: 15, fontWeight: '700' },
});
