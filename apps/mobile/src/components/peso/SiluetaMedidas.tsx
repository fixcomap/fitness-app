import { View } from 'react-native';
import Svg, { Circle, Line, Path, Text as TextoSvg } from 'react-native-svg';

import type { Sexo } from '../../lib/calorias';
import { colores } from '../../theme/tema';

// Silueta propia, de frente y sin detalles, con los lugares donde va la cinta numerados (como en
// puntosDeMedida): 1 cuello, 2 cintura (hombres en el ombligo, mujeres en lo más angosto) y 3 cadera (mujeres,
// en lo más ancho). Se dibuja en una grilla de 200 × 300.

const CUERPO: Record<Sexo, string> = {
  hombre:
    'M88,66 Q100,71 112,66 L140,75 Q147,80 145,92 L133,120 L128,150 L131,186 L128,292 L104,292 L100,204 ' +
    'L96,292 L72,292 L69,186 L72,150 L67,120 L55,92 Q53,80 60,75 Z',
  mujer:
    'M89,66 Q100,71 111,66 L135,75 Q142,80 140,92 L128,118 L123,140 L133,170 L136,188 L126,292 L104,292 ' +
    'L100,206 L96,292 L74,292 L64,188 L67,170 L77,140 L72,118 L60,92 Q58,80 65,75 Z',
};

const BRAZOS: Record<Sexo, [number, number, number, number][]> = {
  hombre: [
    [57, 84, 44, 168],
    [143, 84, 156, 168],
  ],
  mujer: [
    [62, 84, 50, 164],
    [138, 84, 150, 164],
  ],
};

// Cada medida: a qué altura y de dónde a dónde cruza el cuerpo.
const LINEAS: Record<Sexo, { numero: number; y: number; desde: number; hasta: number }[]> = {
  hombre: [
    { numero: 1, y: 58, desde: 89, hasta: 111 },
    { numero: 2, y: 150, desde: 70, hasta: 130 },
  ],
  mujer: [
    { numero: 1, y: 58, desde: 89, hasta: 111 },
    { numero: 2, y: 140, desde: 75, hasta: 125 },
    { numero: 3, y: 184, desde: 63, hasta: 137 },
  ],
};

const X_NUMERO = 22;
const BORDE = { stroke: colores.textoSecundario, strokeOpacity: 0.35, strokeWidth: 1.5 };

export function SiluetaMedidas({ sexo, alto = 260 }: { sexo: Sexo; alto?: number }) {
  return (
    <View
      accessible
      accessibilityLabel={
        sexo === 'hombre'
          ? 'Silueta con dos lugares para medir: 1 el cuello, 2 la cintura.'
          : 'Silueta con tres lugares para medir: 1 el cuello, 2 la cintura, 3 la cadera.'
      }
      style={{ alignItems: 'center' }}
    >
      <Svg width={(alto * 200) / 300} height={alto} viewBox="0 0 200 300">
        <Circle cx={100} cy={32} r={19} fill={colores.pista} {...BORDE} />
        <Path d="M91,48 L109,48 L111,68 L89,68 Z" fill={colores.pista} />
        {BRAZOS[sexo].map(([x1, y1, x2, y2], i) => (
          <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={colores.pista} strokeWidth={13} strokeLinecap="round" />
        ))}
        <Path d={CUERPO[sexo]} fill={colores.pista} {...BORDE} />
        {LINEAS[sexo].map(({ numero, y, desde, hasta }) => [
          <Line key={`g${numero}`} x1={X_NUMERO + 10} y1={y} x2={desde} y2={y} stroke={colores.textoSecundario} strokeWidth={1} strokeDasharray="2 3" />,
          <Line key={`l${numero}`} x1={desde} y1={y} x2={hasta} y2={y} stroke={colores.acento} strokeWidth={3} strokeLinecap="round" />,
          <Circle key={`c${numero}`} cx={X_NUMERO} cy={y} r={10} fill={colores.acento} />,
          <TextoSvg
            key={`t${numero}`}
            x={X_NUMERO}
            y={y + 4.5}
            fill={colores.textoSobreAcento}
            fontSize={13}
            fontWeight="800"
            textAnchor="middle"
          >
            {String(numero)}
          </TextoSvg>,
        ])}
      </Svg>
    </View>
  );
}
