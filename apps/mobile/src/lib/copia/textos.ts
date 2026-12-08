// Textos de la copia para la pantalla Cuenta.
import { ErrorApi } from '../api';

const dosDigitos = (n: number) => String(n).padStart(2, '0');

// "recién", "hace 5 min", "hoy a las 15:04" o "el 6/12 a las 09:30".
export function textoUltimaCopia(ultima: string, ahora: Date): string {
  const fecha = new Date(ultima);
  if (Number.isNaN(fecha.getTime())) return '—';
  const minutos = Math.floor((ahora.getTime() - fecha.getTime()) / 60_000);
  if (minutos < 1) return 'recién';
  if (minutos < 60) return `hace ${minutos} min`;
  const hora = `${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}`;
  const mismoDia = fecha.toDateString() === ahora.toDateString();
  return mismoDia ? `hoy a las ${hora}` : `el ${fecha.getDate()}/${fecha.getMonth() + 1} a las ${hora}`;
}

// Por qué no se pudo copiar, para mostrar debajo de "Copiar ahora".
export function mensajeErrorCopia(e: unknown): string {
  if (e instanceof ErrorApi) {
    if (e.tipo === 'red' || e.tipo === 'tiempo') return 'Sin conexión: la copia se hace cuando vuelva.';
    if (e.tipo === 'sesion') return 'Tu sesión venció. Volvé a entrar para seguir copiando.';
    if (e.tipo === 'no-disponible') return 'La copia en la nube no está disponible ahora. Tus datos siguen en este celu.';
    if (e.tipo === 'pedido' && e.status === 413) return 'Tus datos superan el tamaño de la copia en la nube.';
  }
  return 'No pudimos hacer la copia. Probá de nuevo en un rato.';
}
