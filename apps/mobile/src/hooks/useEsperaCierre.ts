import { useState } from 'react';
import { Platform } from 'react-native';

import { crearEsperaCierre, type EsperaCierre } from '../lib/esperaCierre';

// Una espera de cierre por componente (ver esperaCierre.ts): la misma en cada render.
export function useEsperaCierre(): EsperaCierre {
  const [espera] = useState(() => crearEsperaCierre(Platform.OS === 'ios'));
  return espera;
}
