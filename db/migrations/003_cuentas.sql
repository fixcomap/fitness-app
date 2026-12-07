-- Cuentas opcionales (login). Sin cuenta todo sigue como antes: usuarios y uso_diario no cambian y siguen
-- identificados por el ID de dispositivo. Borrar una cuenta borra en cascada sus identidades y sesiones.

-- Una por persona. El id no cambia nunca: es también el que se le va a pasar a RevenueCat como usuario.
CREATE TABLE cuentas (
  id             uuid        PRIMARY KEY,
  email          text        UNIQUE CHECK (email = lower(email)),
  creada         timestamptz NOT NULL DEFAULT now(),
  ultimo_ingreso timestamptz NOT NULL DEFAULT now()
);

-- Las formas de entrar a cada cuenta: el email (código por mail) y el sub de Google o de Apple.
CREATE TABLE identidades (
  cuenta    uuid        NOT NULL REFERENCES cuentas (id) ON DELETE CASCADE,
  proveedor text        NOT NULL CHECK (proveedor IN ('email', 'google', 'apple')),
  sujeto    text        NOT NULL,
  creada    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (proveedor, sujeto)
);
CREATE INDEX identidades_cuenta ON identidades (cuenta);

-- Sesiones abiertas. Del token solo se guarda su SHA-256: con la base no se puede entrar a ninguna cuenta.
-- vence se estira con el uso; vence_max es el tope desde que se abrió.
CREATE TABLE sesiones (
  id          uuid        PRIMARY KEY,
  cuenta      uuid        NOT NULL REFERENCES cuentas (id) ON DELETE CASCADE,
  token_hash  bytea       NOT NULL UNIQUE,
  creada      timestamptz NOT NULL DEFAULT now(),
  usada       timestamptz NOT NULL DEFAULT now(),
  vence       timestamptz NOT NULL,
  vence_max   timestamptz NOT NULL,
  nombre_celu text        CHECK (char_length(nombre_celu) <= 60)
);
CREATE INDEX sesiones_cuenta ON sesiones (cuenta);

-- El código de un solo uso de cada email (uno vigente por email: pedir otro reemplaza al anterior).
-- Ni el email ni el código se guardan en claro: van como HMAC con AUTH_SECRETO.
CREATE TABLE codigos_email (
  email_hmac  bytea       PRIMARY KEY,
  codigo_hmac bytea       NOT NULL,
  vence       timestamptz NOT NULL,
  intentos    integer     NOT NULL DEFAULT 0 CHECK (intentos >= 0)
);

-- Un registro por mail mandado, para los límites por email y el tope diario total.
CREATE TABLE envios_email (
  email_hmac bytea       NOT NULL,
  enviado    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX envios_email_email ON envios_email (email_hmac, enviado);
CREATE INDEX envios_email_enviado ON envios_email (enviado);
