// Las cuentas en la base. Una por email: entrar con un email que no existe crea la cuenta (no hay "registrarse"
// aparte), y entrar de nuevo con el mismo email cae siempre en la misma cuenta.

// emailRevision: el email de la cuenta de revisión de las tiendas (config.js), o null.
function crearCuentas(pool, { emailRevision = null } = {}) {
  return {
    // La cuenta de ese email (ya verificado con el código), creándola si no existe. { id, email, nueva }
    // En una sola consulta: dos pedidos a la vez con el mismo email no crean dos cuentas.
    async entrarConEmail(email) {
      const { rows } = await pool.query(
        `WITH cuenta AS (
           INSERT INTO cuentas (id, email) VALUES (gen_random_uuid(), $1)
           ON CONFLICT (email) DO UPDATE SET ultimo_ingreso = now()
           RETURNING id, email, (xmax = 0) AS nueva
         ), identidad AS (
           INSERT INTO identidades (cuenta, proveedor, sujeto)
           SELECT id, 'email', email FROM cuenta
           ON CONFLICT (proveedor, sujeto) DO NOTHING
         )
         SELECT id, email, nueva FROM cuenta`,
        [email],
      );
      return rows[0];
    },

    // La cuenta de un usuario de Google (ya verificado el token): la que ya tiene ese sub; si no, la del mismo
    // email (verificado por Google), a la que se suma Google como otra forma de entrar; si no, una nueva.
    // { id, email, nueva }. En una sola consulta, como entrarConEmail.
    async entrarConGoogle({ sub, email }) {
      const { rows } = await pool.query(
        `WITH existente AS (
           SELECT cuenta FROM identidades WHERE proveedor = 'google' AND sujeto = $1
         ), tocada AS (
           UPDATE cuentas SET ultimo_ingreso = now() WHERE id IN (SELECT cuenta FROM existente)
           RETURNING id, email, false AS nueva
         ), cuenta AS (
           INSERT INTO cuentas (id, email)
           SELECT gen_random_uuid(), $2 WHERE NOT EXISTS (SELECT 1 FROM existente)
           ON CONFLICT (email) DO UPDATE SET ultimo_ingreso = now()
           RETURNING id, email, (xmax = 0) AS nueva
         ), identidad AS (
           INSERT INTO identidades (cuenta, proveedor, sujeto)
           SELECT id, 'google', $1 FROM cuenta
           ON CONFLICT (proveedor, sujeto) DO NOTHING
         )
         SELECT id, email, nueva FROM tocada
         UNION ALL
         SELECT id, email, nueva FROM cuenta`,
        [sub, email],
      );
      return rows[0];
    },

    // Lo que ve el usuario en la pantalla Cuenta, o null si la cuenta ya no existe.
    async ver(cuenta) {
      const { rows } = await pool.query(
        `SELECT c.id, c.email, c.creada,
           coalesce((SELECT array_agg(DISTINCT i.proveedor ORDER BY i.proveedor) FROM identidades i WHERE i.cuenta = c.id), '{}') AS metodos,
           (SELECT count(*)::int FROM sesiones s WHERE s.cuenta = c.id AND s.vence > now() AND s.vence_max > now()) AS sesiones
         FROM cuentas c WHERE c.id = $1`,
        [cuenta],
      );
      return rows[0] ?? null;
    },

    // Borra la cuenta y, en cascada, sus identidades, sesiones y su copia en la nube; aparte, el Premium que
    // RevenueCat ató a su id (premium.js: no tiene clave foránea, porque también guarda ids anónimos). No falla si
    // no existía.
    // La cuenta de revisión no: se borran su copia, sus sesiones y sus identidades, pero la cuenta y su Premium
    // quedan con el mismo id, porque el Premium regalado en RevenueCat está atado a ese id. Para el revisor es
    // igual: al volver a entrar (la identidad de email se crea de nuevo), la cuenta está vacía.
    async borrar(cuenta) {
      const { rows } = emailRevision
        ? await pool.query('SELECT 1 FROM cuentas WHERE id = $1 AND email = $2', [cuenta, emailRevision])
        : { rows: [] };
      if (rows.length > 0) {
        await pool.query('DELETE FROM copia_secciones WHERE cuenta = $1', [cuenta]);
        await pool.query('DELETE FROM sesiones WHERE cuenta = $1', [cuenta]);
        await pool.query('DELETE FROM identidades WHERE cuenta = $1', [cuenta]);
        return;
      }
      await pool.query('DELETE FROM cuentas WHERE id = $1', [cuenta]);
      await pool.query('DELETE FROM premium WHERE cliente = $1', [String(cuenta)]);
    },
  };
}

module.exports = { crearCuentas };
