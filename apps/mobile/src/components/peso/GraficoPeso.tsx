import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as TextoSvg } from 'react-native-svg';

import {
  escalaGrafico,
  fechaCorta,
  lineaTendencia,
  posicionEn,
  puntosDelRango,
  type RangoGrafico,
} from '../../lib/graficoPeso';
import { textoKg, type PuntoPeso } from '../../lib/peso';
import { colores } from '../../theme/tema';

const ALTO = 180;
// Los gráficos de medidas (GraficoMedida) usan los mismos márgenes, así las fechas quedan alineadas.
export const MARGEN_IZQUIERDO = 34; // los kg del eje
export const MARGEN_DERECHO = 6;
export const MARGEN_VERTICAL = 8; // que los puntos de arriba y abajo no se corten
export const ALTO_FECHAS = 18;

// Peso real en puntos y tendencia en línea, en el rango elegido. `inicio`: la primera medición, para que en
// "Todo" arranque el mismo día que los gráficos de medidas.
export function GraficoPeso({
  puntos,
  rango,
  hoy,
  inicio,
}: {
  puntos: readonly PuntoPeso[];
  rango: RangoGrafico;
  hoy: string;
  inicio?: string;
}) {
  const [ancho, setAncho] = useState(0);
  const escala = escalaGrafico(puntos, rango, hoy, inicio);
  const dentro = puntosDelRango(puntos, rango, hoy, inicio);

  if (!escala) {
    return (
      <View style={styles.vacio}>
        <Text style={styles.textoVacio}>No hay pesos anotados en este período.</Text>
      </View>
    );
  }

  const anchoUtil = Math.max(0, ancho - MARGEN_IZQUIERDO - MARGEN_DERECHO);
  const altoUtil = ALTO - 2 * MARGEN_VERTICAL;
  const punto = (dia: string, kg: number) => {
    const { x, y } = posicionEn(escala, anchoUtil, altoUtil, dia, kg);
    return { x: x + MARGEN_IZQUIERDO, y: y + MARGEN_VERTICAL };
  };
  const linea = lineaTendencia(puntos, rango, hoy, inicio)
    .map((p) => punto(p.dia, p.kg))
    .map(({ x, y }) => `${x},${y}`)
    .join(' ');
  const ultimo = dentro[dentro.length - 1];

  return (
    <View
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`Peso del ${fechaCorta(escala.desde)} al ${fechaCorta(escala.hasta)}: ${dentro.length} pesos anotados, el último ${textoKg(ultimo.kg)} kg; tendencia ${textoKg(ultimo.tendencia)} kg.`}
    >
      {ancho > 0 && (
        <Svg width={ancho} height={ALTO + ALTO_FECHAS}>
          {escala.marcas.map((kg) => {
            const { y } = punto(escala.desde, kg);
            return [
              <Line key={`l${kg}`} x1={MARGEN_IZQUIERDO} x2={ancho} y1={y} y2={y} stroke={colores.borde} strokeWidth={1} />,
              <TextoSvg key={`t${kg}`} x={0} y={y + 4} fill={colores.textoSecundario} fontSize={11}>
                {Number.isInteger(kg) ? String(kg) : textoKg(kg)}
              </TextoSvg>,
            ];
          })}
          {dentro.map((p) => {
            const { x, y } = punto(p.dia, p.kg);
            return <Circle key={p.dia} cx={x} cy={y} r={3.5} fill={colores.textoSecundario} />;
          })}
          <Polyline points={linea} fill="none" stroke={colores.acento} strokeWidth={2.5} strokeLinejoin="round" />
          <TextoSvg x={MARGEN_IZQUIERDO} y={ALTO + ALTO_FECHAS - 4} fill={colores.textoSecundario} fontSize={11}>
            {fechaCorta(escala.desde)}
          </TextoSvg>
          <TextoSvg x={ancho} y={ALTO + ALTO_FECHAS - 4} fill={colores.textoSecundario} fontSize={11} textAnchor="end">
            {fechaCorta(escala.hasta)}
          </TextoSvg>
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  vacio: { height: ALTO + ALTO_FECHAS, alignItems: 'center', justifyContent: 'center' },
  textoVacio: { color: colores.textoSecundario, fontSize: 14 },
});
