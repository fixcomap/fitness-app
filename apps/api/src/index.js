const config = require('./config');
const pool = require('./db');
const { crearApp } = require('./app');

const { crearProveedor } = require('./ia');
const { crearLimpieza, programarLimpieza } = require('./limpieza');
const { crearAuth, crearLimpiezaCuentas } = require('./cuentas');
const { crearCopia } = require('./copia');
const { crearReportes } = require('./reportes');

const auth = crearAuth(pool, config.cuentas);
// La copia necesita las cuentas: sin ellas no hay sesión con qué pedirla.
const copia = auth && config.copia.activa ? crearCopia(pool, config.copia) : null;
// Los reportes de la IA salen por mail, con el mailer de las cuentas.
const reportes = auth?.mailer
  ? crearReportes(pool, { mailer: auth.mailer, topeDia: config.cuentas.mail.topeDia, iaNombre: config.ia.proveedor })
  : null;
const app = crearApp({
  pool,
  ia: crearProveedor(config.ia),
  limitesDiarios: config.ia.limitesDiarios,
  topeIaDia: config.ia.topeDia,
  auth,
  copia,
  reportes,
});

const servidor = app.listen(config.puerto, () => {
  console.log(`API escuchando en el puerto ${config.puerto}`);
  const { ia } = config;
  console.log(
    ia.proveedor
      ? `IA: ${ia.proveedor} (foto: ${ia.modeloFoto}, coach: ${ia.modeloCoach}; tope: ${ia.topeDia} pedidos por día)`
      : `IA apagada: ${ia.motivo}`,
  );
  const { cuentas } = config;
  console.log(
    !cuentas.activas
      ? `Cuentas apagadas: ${cuentas.motivo}`
      : `Cuentas: mails ${cuentas.mail.proveedor ? `con ${cuentas.mail.proveedor}` : `apagados (${cuentas.mail.motivo})`}; ` +
          `Google ${cuentas.google.clientes ? 'prendido' : `apagado (${cuentas.google.motivo})`}; ` +
          `cuenta de revisión ${cuentas.revision.revision ? 'prendida' : `apagada (${cuentas.revision.motivo})`}`,
  );
  console.log(
    copia
      ? 'Copia en la nube: prendida'
      : `Copia en la nube apagada: ${config.copia.activa ? 'las cuentas están apagadas' : config.copia.motivo}`,
  );
});

// Uso diario de más de 90 días y lo vencido de las cuentas: se borra al arrancar y una vez por día.
const limpiarUso = crearLimpieza(pool);
const limpiarCuentas = crearLimpiezaCuentas(pool);
const frenarLimpieza = programarLimpieza(async () => {
  await limpiarUso();
  await limpiarCuentas();
});

// Cloud Run manda SIGTERM antes de apagar la instancia: cerrar ordenado
process.on('SIGTERM', () => {
  frenarLimpieza();
  servidor.close(() => pool.end().finally(() => process.exit(0)));
});
