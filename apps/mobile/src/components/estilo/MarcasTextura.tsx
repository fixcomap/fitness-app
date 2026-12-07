import { memo, useMemo } from 'react';
import { G, Path } from 'react-native-svg';

import { agruparMarcas, type Marca } from '../../lib/estilo/textura';

// Dibuja las marcas de la textura del color del fondo, encima de lo que hay que "gastar".
export const MarcasTextura = memo(function MarcasTextura({ marcas, color }: { marcas: Marca[]; color: string }) {
  const { relleno, trazos } = useMemo(() => agruparMarcas(marcas), [marcas]);
  return (
    <G>
      {relleno !== '' && <Path d={relleno} fill={color} />}
      {trazos.map((t) => (
        <Path key={t.ancho} d={t.d} stroke={color} strokeWidth={t.ancho} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
    </G>
  );
});
