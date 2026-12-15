// Códigos de un solo uso por mail. Ni el email ni el código se guardan en claro: van como HMAC-SHA256 con
// AUTH_SECRETO, y el código se compara en tiempo constante.
//
// Reglas (LIMITES_CODIGOS):
// - 6 dígitos, vence a los 10 minutos y sirve una sola vez. Pedir otro reemplaza al anterior.
// - 5 intentos: al quinto error el código se borra y hay que pedir otro.
// - Por email: 3 mails cada 15 minutos y 10 en 24 horas. Entre todos: el tope diario de la config.
// - Por IP: 5 cada 15 minutos y 10 en 24 horas, así una sola conexión no agota el tope diario de todos pidiendo
//   códigos para emails inventados. En IPv6 cuenta la red /64 (cada conexión suele tener una entera).
// Los límites se cuentan en la base (envios_email): el limitador en memoria es por instancia de Cloud Run. La IP
// se guarda como HMAC con AUTH_SECRETO, nunca en claro, y se borra con el resto a las 24 horas.
const crypto = require('node:crypto');
const net = require('node:net');
const { z } = require('zod');

const LIMITES_CODIGOS = {
  vigenciaMinutos: 10,
  intentos: 5,
  porEmailCada15Min: 3,
  porEmailPorDia: 10,
  porIpCada15Min: 5,
  porIpPorDia: 10,
};

const esquemaEmail = z.email().max(254);

// El email en minúscula y sin espacios, o null si no es un email.
function normalizarEmail(texto) {
  if (typeof texto !== 'string') return null;
  const email = texto.trim().toLowerCase();
  return esquemaEmail.safeParse(email).success ? email : null;
}

const generarCodigo = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

// El código que escribió el usuario: 6 dígitos (se aceptan espacios en el medio, por si lo pegó así).
function leerCodigo(texto) {
  if (typeof texto !== 'string') return null;
  const codigo = texto.replace(/\s+/g, '');
  return /^\d{6}$/.test(codigo) ? codigo : null;
}

// Los grupos de una IPv6 (8 números), o null. Acepta la forma corta (::) y una IPv4 al final (64:ff9b::1.2.3.4).
function gruposIpv6(ip) {
  let texto = ip;
  const ipv4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(texto);
  if (ipv4) {
    const [a, b, c, d] = ipv4[1].split('.').map(Number);
    texto = texto.slice(0, -ipv4[1].length) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const partes = (t) => (t ? t.split(':') : []);
  const [izquierda, derecha] = texto.split('::');
  const grupos =
    derecha === undefined
      ? partes(izquierda)
      : [...partes(izquierda), ...Array(8 - partes(izquierda).length - partes(derecha).length).fill('0'), ...partes(derecha)];
  return grupos.length === 8 ? grupos.map((g) => parseInt(g, 16)) : null;
}

// De qué conexión viene un pedido, para el límite por IP: la IPv4 tal cual o la red /64 de una IPv6. Una IPv4
// escrita como IPv6 (::ffff:1.2.3.4, como la da Node a veces) cuenta como la IPv4. null si no es una IP.
function claveIp(ip) {
  if (typeof ip !== 'string') return null;
  let limpia = ip.trim().toLowerCase().replace(/%.*$/, '');
  const mapeada = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(limpia);
  if (mapeada) limpia = mapeada[1];
  if (net.isIPv4(limpia)) return limpia;
  if (!net.isIPv6(limpia)) return null;
  const grupos = gruposIpv6(limpia);
  return grupos ? `${grupos.slice(0, 4).map((g) => g.toString(16)).join(':')}::/64` : null;
}

const hmac = (secreto, texto) => crypto.createHmac('sha256', secreto).update(texto, 'utf8').digest();

// revision: { email, codigo } de la cuenta de revisión (config.js), o null. Ese email recibe siempre su código fijo
// y no se le manda mail; el resto (vencimiento, intentos, un solo uso, límites por email e IP) es igual.
function crearCodigos(pool, { secreto, topeDia, limites = LIMITES_CODIGOS, revision = null }) {
  const hmacEmail = (email) => hmac(secreto, `email:${email}`);
  const hmacCodigo = (email, codigo) => hmac(secreto, `codigo:${email}:${codigo}`);
  const hmacIp = (ip) => {
    const clave = claveIp(ip);
    return clave ? hmac(secreto, `ip:${clave}`) : null;
  };
  const hmacRevision = revision ? hmacEmail(revision.email) : null;
  const esRevision = (emailHmac) => hmacRevision !== null && crypto.timingSafeEqual(emailHmac, hmacRevision);

  return {
    // Si se puede mandar otro mail a ese email desde esa IP: { permitido: true, codigo, sinMail } (ya guardado y
    // contado) o { permitido: false, motivo: 'email' | 'ip' | 'total' }. Sin IP (o una que no es IP) no hay
    // límite por IP. sinMail: es la cuenta de revisión (con su código fijo) y no hay que mandar nada; por eso
    // tampoco la frena el tope diario de mails entre todos.
    async pedir(email, { ip = null } = {}) {
      const emailHmac = hmacEmail(email);
      const ipHmac = hmacIp(ip);
      const sinMail = esRevision(emailHmac);
      const { rows } = await pool.query(
        `SELECT
           count(*) FILTER (WHERE email_hmac = $1 AND enviado > now() - interval '15 minutes')::int AS ultimos,
           count(*) FILTER (WHERE email_hmac = $1)::int AS del_email,
           count(*) FILTER (WHERE ip_hmac = $2 AND enviado > now() - interval '15 minutes')::int AS ultimos_ip,
           count(*) FILTER (WHERE ip_hmac = $2)::int AS de_ip,
           count(*)::int AS total
         FROM envios_email WHERE enviado > now() - interval '1 day'`,
        [emailHmac, ipHmac],
      );
      const { ultimos, del_email: delEmail, ultimos_ip: ultimosIp, de_ip: deIp, total } = rows[0];
      if (ultimos >= limites.porEmailCada15Min || delEmail >= limites.porEmailPorDia) {
        return { permitido: false, motivo: 'email' };
      }
      if (ultimosIp >= limites.porIpCada15Min || deIp >= limites.porIpPorDia) return { permitido: false, motivo: 'ip' };
      if (total >= topeDia && !sinMail) return { permitido: false, motivo: 'total' };

      const codigo = sinMail ? revision.codigo : generarCodigo();
      await pool.query('INSERT INTO envios_email (email_hmac, ip_hmac) VALUES ($1, $2)', [emailHmac, ipHmac]);
      await pool.query(
        `INSERT INTO codigos_email (email_hmac, codigo_hmac, vence, intentos)
         VALUES ($1, $2, now() + make_interval(mins => $3::integer), 0)
         ON CONFLICT (email_hmac) DO UPDATE SET codigo_hmac = EXCLUDED.codigo_hmac, vence = EXCLUDED.vence, intentos = 0`,
        [emailHmac, hmacCodigo(email, codigo), limites.vigenciaMinutos],
      );
      return { permitido: true, codigo, sinMail };
    },

    // 'ok' (y el código ya no sirve más), 'incorrecto' (con quedan: intentos que quedan), 'agotado' (fue el
    // último intento) o 'vencido' (no hay código vigente: venció, ya se usó o nunca se pidió).
    async verificar(email, codigo) {
      const emailHmac = hmacEmail(email);
      // Cada intento suma antes de comparar: dos intentos a la vez no se saltean el límite.
      const { rows } = await pool.query(
        `UPDATE codigos_email SET intentos = intentos + 1
         WHERE email_hmac = $1 AND vence > now() AND intentos < $2
         RETURNING codigo_hmac, intentos`,
        [emailHmac, limites.intentos],
      );
      if (rows.length === 0) return { resultado: 'vencido' };

      const guardado = Buffer.from(rows[0].codigo_hmac);
      const escrito = hmacCodigo(email, codigo);
      if (guardado.length === escrito.length && crypto.timingSafeEqual(guardado, escrito)) {
        // Un solo uso: si otro pedido ya lo usó, este no lo borra y no entra.
        const borrado = await pool.query('DELETE FROM codigos_email WHERE email_hmac = $1 AND codigo_hmac = $2', [
          emailHmac,
          guardado,
        ]);
        return borrado.rowCount > 0 ? { resultado: 'ok' } : { resultado: 'vencido' };
      }
      const quedan = limites.intentos - rows[0].intentos;
      if (quedan <= 0) {
        await pool.query('DELETE FROM codigos_email WHERE email_hmac = $1', [emailHmac]);
        return { resultado: 'agotado' };
      }
      return { resultado: 'incorrecto', quedan };
    },
  };
}

module.exports = { LIMITES_CODIGOS, normalizarEmail, generarCodigo, leerCodigo, claveIp, hmac, crearCodigos };
