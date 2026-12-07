// Códigos de un solo uso por mail. Ni el email ni el código se guardan en claro: van como HMAC-SHA256 con
// AUTH_SECRETO, y el código se compara en tiempo constante.
//
// Reglas (LIMITES_CODIGOS):
// - 6 dígitos, vence a los 10 minutos y sirve una sola vez. Pedir otro reemplaza al anterior.
// - 5 intentos: al quinto error el código se borra y hay que pedir otro.
// - Por email: 3 mails cada 15 minutos y 10 en 24 horas. Entre todos: el tope diario de la config.
// Los límites se cuentan en la base (envios_email): el limitador por IP es por instancia de Cloud Run.
const crypto = require('node:crypto');
const { z } = require('zod');

const LIMITES_CODIGOS = {
  vigenciaMinutos: 10,
  intentos: 5,
  porEmailCada15Min: 3,
  porEmailPorDia: 10,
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

const hmac = (secreto, texto) => crypto.createHmac('sha256', secreto).update(texto, 'utf8').digest();

function crearCodigos(pool, { secreto, topeDia, limites = LIMITES_CODIGOS }) {
  const hmacEmail = (email) => hmac(secreto, `email:${email}`);
  const hmacCodigo = (email, codigo) => hmac(secreto, `codigo:${email}:${codigo}`);

  return {
    // Si se puede mandar otro mail a ese email: { permitido: true, codigo } (ya guardado y contado) o
    // { permitido: false, motivo: 'email' | 'total' }.
    async pedir(email) {
      const emailHmac = hmacEmail(email);
      const { rows } = await pool.query(
        `SELECT
           count(*) FILTER (WHERE email_hmac = $1 AND enviado > now() - interval '15 minutes')::int AS ultimos,
           count(*) FILTER (WHERE email_hmac = $1)::int AS del_email,
           count(*)::int AS total
         FROM envios_email WHERE enviado > now() - interval '1 day'`,
        [emailHmac],
      );
      const { ultimos, del_email: delEmail, total } = rows[0];
      if (ultimos >= limites.porEmailCada15Min || delEmail >= limites.porEmailPorDia) {
        return { permitido: false, motivo: 'email' };
      }
      if (total >= topeDia) return { permitido: false, motivo: 'total' };

      const codigo = generarCodigo();
      await pool.query('INSERT INTO envios_email (email_hmac) VALUES ($1)', [emailHmac]);
      await pool.query(
        `INSERT INTO codigos_email (email_hmac, codigo_hmac, vence, intentos)
         VALUES ($1, $2, now() + make_interval(mins => $3::integer), 0)
         ON CONFLICT (email_hmac) DO UPDATE SET codigo_hmac = EXCLUDED.codigo_hmac, vence = EXCLUDED.vence, intentos = 0`,
        [emailHmac, hmacCodigo(email, codigo), limites.vigenciaMinutos],
      );
      return { permitido: true, codigo };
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

module.exports = { LIMITES_CODIGOS, normalizarEmail, generarCodigo, leerCodigo, hmac, crearCodigos };
