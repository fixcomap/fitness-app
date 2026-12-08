-- Copia en la nube de los datos de la app, por secciones (perfil, rutinas, el diario de cada mes, etc.). Solo
-- para cuentas: borrar la cuenta borra su copia en cascada. Los datos van comprimidos con gzip y cifrados con
-- AES-256-GCM en la API (copia/cifrado.js): la base nunca los ve en claro.
CREATE TABLE copia_secciones (
  cuenta        uuid        NOT NULL REFERENCES cuentas (id) ON DELETE CASCADE,
  -- Un nombre corto en minúscula, y para el diario el mes: comidas:2026-12.
  seccion       text        NOT NULL CHECK (seccion ~ '^[a-z][a-z0-9-]{0,29}(:[0-9]{4}-[0-9]{2})?$'),
  -- Sube en 1 con cada cambio. Para guardar hay que mandar la versión de la que se partió (si otro celu
  -- subió antes, no coincide y la API responde 409).
  version       integer     NOT NULL CHECK (version >= 1),
  -- El texto cifrado con la etiqueta de GCM al final, y el IV de 12 bytes con que se cifró.
  datos         bytea       NOT NULL,
  iv            bytea       NOT NULL CHECK (octet_length(iv) = 12),
  -- Con qué clave se cifró, para poder rotarla más adelante.
  clave_version smallint    NOT NULL CHECK (clave_version >= 1),
  -- Lo que ocupa datos: con esto se controlan los topes por sección y por cuenta.
  bytes         integer     NOT NULL CHECK (bytes = octet_length(datos)),
  actualizada   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cuenta, seccion)
);
