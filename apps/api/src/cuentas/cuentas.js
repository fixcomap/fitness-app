// Las cuentas en la base. Una por email: entrar con un email que no existe crea la cuenta (no hay "registrarse"
// aparte), y entrar de nuevo con el mismo email cae siempre en la misma cuenta.

function crearCuentas(pool) {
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
  };
}

module.exports = { crearCuentas };
