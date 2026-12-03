import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { Alimento } from '../../lib/comida/alimentos';
import {
  anchoGramos,
  cambiarMedida,
  cambiarPorcion,
  gramosDe,
  gramosEscritos,
  medidaDe,
  medidasDe,
  mlEscritos,
  nutrientesCantidad,
  pasoCantidad,
  porcionesDe,
  textoCantidad,
  textoGramos,
  textoLitros,
  type Cantidad,
  type Medida,
} from '../../lib/comida/porciones';
import { formatearNumero } from '../../lib/formato';
import { colores, radios } from '../../theme/tema';

interface ControlPorcionProps {
  alimento: Alimento;
  cantidad: Cantidad;
  onCambiar: (cantidad: Cantidad) => void;
  compacto?: boolean; // en el escáner: sin selector Unidades/Gramos y con los macros en una línea
}

const NOMBRE_MEDIDA: Record<Medida, string> = { unidades: 'Unidades', gramos: 'Gramos', ml: 'ml', L: 'L' };
const ETIQUETA_MEDIDA: Record<Medida, string> = { unidades: 'Unidades', gramos: 'Gramos', ml: 'Mililitros', L: 'Litros' };

// Unidades, gramos, ml o L (los líquidos), la porción (si hay más de una), − y +, y las kcal y macros.
export function ControlPorcion({ alimento, cantidad, onCambiar, compacto = false }: ControlPorcionProps) {
  const n = nutrientesCantidad(alimento, cantidad);
  const medidas = medidasDe(alimento);
  const actual = medidaDe(cantidad);
  const porciones = porcionesDe(alimento);
  const porcion = cantidad.modo === 'unidades' ? porciones[cantidad.porcion] : undefined;

  return (
    <View style={styles.contenedor}>
      {medidas.length > 1 && !compacto && (
        <View style={styles.selector} accessibilityRole="tablist">
          {medidas.map((medida) => {
            const activo = actual === medida;
            return (
              <Pressable
                key={medida}
                onPress={() => onCambiar(cambiarMedida(alimento, cantidad, medida))}
                style={[styles.opcion, activo && styles.opcionActiva]}
                accessibilityRole="tab"
                accessibilityState={{ selected: activo }}
                accessibilityLabel={ETIQUETA_MEDIDA[medida]}
              >
                <Text style={[styles.textoOpcion, activo && styles.textoOpcionActiva]}>{NOMBRE_MEDIDA[medida]}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Las porciones del alimento: cucharadita, cucharada, taza… */}
      {!compacto && cantidad.modo === 'unidades' && porciones.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.porciones}
          accessibilityRole="radiogroup"
          accessibilityLabel="Porción"
        >
          {porciones.map((p, i) => {
            const activa = cantidad.porcion === i;
            return (
              <Pressable
                key={`${p.nombre}-${i}`}
                onPress={() => onCambiar(cambiarPorcion(alimento, cantidad, i))}
                style={[styles.chip, activa && styles.chipActivo]}
                accessibilityRole="radio"
                accessibilityState={{ selected: activa }}
                accessibilityLabel={`${p.nombre}, ${formatearNumero(p.gramos)} gramos`}
              >
                <Text style={[styles.textoChip, activa && styles.textoChipActivo]}>{p.nombre}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      <View style={styles.fila}>
        <BotonPaso icono="remove" etiqueta="Menos" onPress={() => onCambiar(pasoCantidad(alimento, cantidad, -1))} />
        <View style={[styles.centro, compacto && styles.centroCompacto]}>
          {cantidad.modo === 'gramos' ? (
            <EntradaNumero
              valor={cantidad.gramos}
              texto={textoGramos}
              leer={(t) => gramosEscritos(t, cantidad.gramos)}
              sufijo="g"
              etiqueta="Gramos"
              compacto={compacto}
              onValor={(gramos) => onCambiar({ modo: 'gramos', gramos })}
            />
          ) : cantidad.modo === 'ml' ? (
            <EntradaNumero
              valor={cantidad.ml}
              texto={cantidad.litros ? textoLitros : textoGramos}
              leer={(t) => mlEscritos(t, cantidad.ml, cantidad.litros)}
              sufijo={cantidad.litros ? 'L' : 'ml'}
              etiqueta={cantidad.litros ? 'Litros' : 'Mililitros'}
              decimales={cantidad.litros}
              compacto={compacto}
              onValor={(ml) => onCambiar({ ...cantidad, ml })}
            />
          ) : (
            <Text style={[styles.valor, compacto && styles.valorCompacto]} numberOfLines={1} adjustsFontSizeToFit>
              {textoCantidad(alimento, cantidad)}
            </Text>
          )}
          {(porcion || cantidad.modo === 'ml') && (
            <Text style={styles.gramos}>
              {porcion?.estimada ? '≈ ' : ''}
              {formatearNumero(gramosDe(alimento, cantidad))} g
            </Text>
          )}
        </View>
        <BotonPaso icono="add" etiqueta="Más" onPress={() => onCambiar(pasoCantidad(alimento, cantidad, 1))} />
      </View>

      {compacto ? (
        <Text style={styles.lineaMacros}>
          <Text style={styles.negrita}>{formatearNumero(n.proteinas)} g</Text> prot.{'   '}
          <Text style={styles.negrita}>{formatearNumero(n.carbos)} g</Text> carbos{'   '}
          <Text style={styles.negrita}>{formatearNumero(n.grasas)} g</Text> grasas
        </Text>
      ) : (
        <View style={styles.nutrientes}>
          <View style={styles.kcal}>
            <Text style={styles.numeroKcal}>{formatearNumero(n.kcal)}</Text>
            <Text style={styles.etiqueta}>kcal</Text>
          </View>
          <Macro gramos={n.proteinas} nombre="Proteínas" />
          <Macro gramos={n.carbos} nombre="Carbos" />
          <Macro gramos={n.grasas} nombre="Grasas" />
        </View>
      )}
    </View>
  );
}

// Los gramos, ml o L se pueden escribir: se aplican al confirmar o al salir del campo. `leer` devuelve el
// valor nuevo, o null si no cambió o no es válido.
function EntradaNumero({
  valor,
  texto: formatear,
  leer,
  sufijo,
  etiqueta,
  decimales = false,
  compacto,
  onValor,
}: {
  valor: number;
  texto: (valor: number) => string;
  leer: (texto: string) => number | null;
  sufijo: string;
  etiqueta: string;
  decimales?: boolean; // los litros: "1,5"
  compacto: boolean;
  onValor: (valor: number) => void;
}) {
  const [texto, setTexto] = useState<string | null>(null); // null = no se está escribiendo
  const aplicar = () => {
    const leido = texto === null ? null : leer(texto);
    if (leido !== null) onValor(leido);
    setTexto(null);
  };
  const visible = texto ?? formatear(valor);
  const tamano = compacto ? TAMANO_COMPACTO : TAMANO_VALOR;
  return (
    <View style={styles.filaGramos}>
      <TextInput
        value={visible}
        onFocus={() => setTexto(formatear(valor))}
        onChangeText={setTexto}
        onBlur={aplicar}
        onSubmitEditing={aplicar}
        keyboardType={decimales ? 'decimal-pad' : 'number-pad'}
        selectTextOnFocus
        maxLength={5}
        style={[styles.valor, compacto && styles.valorCompacto, styles.entrada, { width: anchoGramos(visible) * tamano }]}
        accessibilityLabel={etiqueta}
      />
      <Text style={[styles.valor, compacto && styles.valorCompacto]}> {sufijo}</Text>
    </View>
  );
}

function BotonPaso({ icono, etiqueta, onPress }: { icono: 'add' | 'remove'; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.paso, pressed && styles.presionado]}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
    >
      <Ionicons name={icono} size={24} color={colores.texto} />
    </Pressable>
  );
}

function Macro({ gramos, nombre }: { gramos: number; nombre: string }) {
  return (
    <View style={styles.macro}>
      <Text style={styles.numeroMacro}>{formatearNumero(gramos)} g</Text>
      <Text style={styles.etiqueta}>{nombre}</Text>
    </View>
  );
}

const TAMANO_VALOR = 30;
const TAMANO_COMPACTO = 22;

const styles = StyleSheet.create({
  contenedor: { gap: 16 },
  presionado: { opacity: 0.7 },
  selector: { flexDirection: 'row', backgroundColor: colores.fondo, borderRadius: 14, padding: 4 },
  opcion: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  opcionActiva: { backgroundColor: colores.texto },
  textoOpcion: { color: colores.textoSecundario, fontSize: 15, fontWeight: '700' },
  textoOpcionActiva: { color: colores.textoSobreAcento },
  porciones: { gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radios.pill,
    borderWidth: 1,
    borderColor: colores.borde,
  },
  chipActivo: { backgroundColor: colores.tarjetaElevada, borderColor: colores.texto },
  textoChip: { color: colores.textoSecundario, fontSize: 14, fontWeight: '700' },
  textoChipActivo: { color: colores.texto },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  centro: { flex: 1, alignItems: 'center', gap: 2 },
  centroCompacto: { alignItems: 'flex-start' },
  valor: { color: colores.texto, fontSize: TAMANO_VALOR, fontWeight: '800' },
  valorCompacto: { fontSize: TAMANO_COMPACTO },
  filaGramos: { flexDirection: 'row', alignItems: 'baseline' },
  entrada: { padding: 0, textAlign: 'right', fontVariant: ['tabular-nums'] },
  gramos: { color: colores.textoSecundario, fontSize: 14 },
  paso: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colores.tarjetaElevada,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nutrientes: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: colores.fondo,
    borderRadius: radios.medio,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 8,
  },
  kcal: { flex: 1.3 },
  numeroKcal: { color: colores.acento, fontSize: 26, fontWeight: '800' },
  macro: { flex: 1 },
  numeroMacro: { color: colores.texto, fontSize: 18, fontWeight: '800' },
  etiqueta: { color: colores.textoSecundario, fontSize: 13 },
  lineaMacros: { color: colores.textoSecundario, fontSize: 14 },
  negrita: { color: colores.texto, fontWeight: '800' },
});
