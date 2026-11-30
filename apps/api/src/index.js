const config = require('./config');
const pool = require('./db');
const { crearApp } = require('./app');

const { crearProveedor } = require('./ia');
const { crearLimpieza, programarLimpieza } = require('./limpieza');

const app =crearApp({ pool, ia: crearProveedor(config.ia), limitesDiarios: config.ia.limitesDiarios });

const servidor = app.listen(config.puerto, () => {
  console.log(`API escuchando en el puerto ${config.puerto}`);
  const { ia } = config;
  console.log(
    ia.proveedor
      ? `IA: ${ia.proveedor} (foto: ${ia.modeloFoto}, coach: ${ia.modeloCoach})`
      : `IA apagada: ${ia.motivo}`,
  );
});

// Uso diario de más de 90 días: se borra al arrancar y una vez por día.
const frenarLimpieza = programarLimpieza(crearLimpieza(pool));

// Cloud Run manda SIGTERM antes de apagar la instancia: cerrar ordenado
process.on('SIGTERM', () => {
  frenarLimpieza();
  servidor.close(() => pool.end().finally(() => process.exit(0)));
});
