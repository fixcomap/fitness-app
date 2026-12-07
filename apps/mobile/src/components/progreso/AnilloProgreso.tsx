import { type ReactNode, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { generarTextura } from '../../lib/estilo/textura';
import { ESTILO_TEXTURA, ROJO_TITULO } from '../../theme/estilo';
import { colores } from '../../theme/tema';
import { MarcasTextura } from '../estilo/MarcasTextura';

interface AnilloProgresoProps {
  porcentaje: number; // 0 a 100, arranca arriba y avanza en sentido horario
  tamano: number;
  grosor: number;
  color?: string;
  colorPista?: string;
  // Cuero gastado sobre el anillo (como los títulos); colorFondo es el de la tarjeta.
  textura?: { semilla: string; colorFondo: string };
  children?: ReactNode; // lo que va en el centro
}

export function AnilloProgreso({
  porcentaje,
  tamano,
  grosor,
  color,
  colorPista = colores.pista,
  textura,
  children,
}: AnilloProgresoProps) {
  const radio = (tamano - grosor) / 2;
  const circunferencia = 2 * Math.PI * radio;
  const centro = tamano / 2;
  const p = Math.max(0, Math.min(100, porcentaje));
  const conTextura = ESTILO_TEXTURA && textura;
  const colorAnillo = color ?? (conTextura ? ROJO_TITULO : colores.acento);

  const semilla = conTextura ? conTextura.semilla : null;
  const marcas = useMemo(() => {
    if (semilla === null) return [];
    // Solo sobre el anillo, y un poquito afuera para que el borde quede rasgado.
    const adentro = radio - grosor / 2 - 1.5;
    const afuera = radio + grosor / 2 + 1.5;
    return generarTextura({
      semilla,
      ancho: tamano,
      alto: tamano,
      densidad: 2.5,
      dentro: (x, y) => {
        const d = Math.hypot(x - centro, y - centro);
        return d >= adentro && d <= afuera;
      },
    });
  }, [semilla, radio, grosor, tamano, centro]);

  return (
    <View style={{ width: tamano, height: tamano }}>
      <Svg width={tamano} height={tamano}>
        <Circle cx={centro} cy={centro} r={radio} stroke={colorPista} strokeWidth={grosor} fill="none" />
        {p > 0 && (
          <Circle
            cx={centro}
            cy={centro}
            r={radio}
            stroke={colorAnillo}
            strokeWidth={grosor}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circunferencia} ${circunferencia}`}
            strokeDashoffset={circunferencia * (1 - p / 100)}
            transform={`rotate(-90 ${centro} ${centro})`}
          />
        )}
        {conTextura && <MarcasTextura marcas={marcas} color={conTextura.colorFondo} />}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centro]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  centro: { alignItems: 'center', justifyContent: 'center' },
});
