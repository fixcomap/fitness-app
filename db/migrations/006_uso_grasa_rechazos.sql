-- Grasa con foto: los intentos rechazados por la IA, con su propio tope por mes (ver LIMITE_RECHAZOS_GRASA_MES en
-- src/ia/grasa.js). Se guardan por día, como el resto del uso, y se suman en el mes de Argentina.
ALTER TABLE uso_diario
  ADD COLUMN grasa_rechazos integer NOT NULL DEFAULT 0 CHECK (grasa_rechazos >= 0);
