import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as TextoSvg } from 'react-native-svg';

import { escalaMedida, puntosEntre, type PuntoMedida, type SerieMedida } from '../../lib/graficoMedidas';
import { fechaCorta, posicionEn } from '../../lib/graficoPeso';
import { colores } from '../../theme/tema';
import { ALTO_FECHAS, MARGEN_DERECHO, MARGEN_IZQUIERDO, MARGEN_VERTICAL } from './GraficoPeso';

const ALTO = 110;

const UNIDAD: Record<SerieMedida, string> = { cintura: 'cm', grasa: '%', fuerza: 'kg' };
const NOMBRE: Record<SerieMedida, string> = {
  cintura: 'Cintura',
  grasa: 'Grasa corporal estimada',
  fuerza: 'Fuerza estimada (una repetición máxima)',
};

const numero = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ','));

// Cintura o grasa corporal estimada, entre los mismos días que el gráfico del peso. Las mediciones son pocas y
// salteadas: puntos unidos por una línea. En la grasa, cada punto lleva una barrita con su rango probable.
export function GraficoMedida({
  puntos,
  serie,
  desde,
  hoy,
}: {
  puntos: readonly PuntoMedida[];
  serie: SerieMedida;
  desde: string;
  hoy: string;
}) {
  const [ancho, setAncho] = useState(0);
  const escala = escalaMedida(puntos, serie, desde, hoy);
  const dentro = puntosEntre(puntos, desde, hoy);
  const unidad = UNIDAD[serie];

  if (!escala) {
    return (
      <View style={styles.vacio}>
        <Text style={styles.textoVacio}>
          {serie === 'fuerza' ? 'Todavía no hay series con peso.' : 'No hay mediciones en este período.'}
        </Text>
      </View>
    );
  }

  const anchoUtil = Math.max(0, ancho - MARGEN_IZQUIERDO - MARGEN_DERECHO);
  const altoUtil = ALTO - 2 * MARGEN_VERTICAL;
  const punto = (dia: string, valor: number) => {
    const { x, y } = posicionEn(escala, anchoUtil, altoUtil, dia, valor);
    return { x: x + MARGEN_IZQUIERDO, y: y + MARGEN_VERTICAL };
  };
  const ultimo = dentro[dentro.length - 1];

  return (
    <View
      onLayout={(e) => setAncho(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`${NOMBRE[serie]} del ${fechaCorta(escala.desde)} al ${fechaCorta(escala.hasta)}: ${dentro.length} ${dentro.length === 1 ? 'medición' : 'mediciones'}, la última ${numero(Math.round(ultimo.valor * 10) / 10)} ${unidad}.`}
    >
      {ancho > 0 && (
        <Svg width={ancho} height={ALTO + ALTO_FECHAS}>
          {escala.marcas.map((v) => {
            const { y } = punto(escala.desde, v);
            return [
              <Line key={`l${v}`} x1={MARGEN_IZQUIERDO} x2={ancho} y1={y} y2={y} stroke={colores.borde} strokeWidth={1} />,
              <TextoSvg key={`t${v}`} x={0} y={y + 4} fill={colores.textoSecundario} fontSize={11}>
                {numero(v)}
              </TextoSvg>,
            ];
          })}
          {dentro.map((p) => {
            if (p.margen === 0) return null;
            const arriba = punto(p.dia, p.valor + p.margen);
            const abajo = punto(p.dia, Math.max(escala.minKg, p.valor - p.margen));
            return (
              <Line
                key={`m${p.dia}`}
                x1={arriba.x}
                x2={abajo.x}
                y1={arriba.y}
                y2={abajo.y}
                stroke={colores.textoSecundario}
                strokeOpacity={0.4}
                strokeWidth={6}
                strokeLinecap="round"
              />
            );
          })}
          {dentro.length > 1 && (
            <Polyline
              points={dentro
                .map((p) => punto(p.dia, p.valor))
                .map(({ x, y }) => `${x},${y}`)
                .join(' ')}
              fill="none"
              stroke={colores.acento}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
          {dentro.map((p) => {
            const { x, y } = punto(p.dia, p.valor);
            return <Circle key={p.dia} cx={x} cy={y} r={4} fill={colores.acento} />;
          })}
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
