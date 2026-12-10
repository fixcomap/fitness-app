-- Estimación de grasa corporal con foto (POST /cuerpo/grasa): contador aparte, con límite por mes (se suma el
-- del día y el límite se cuenta sobre los días del mes de Argentina; ver uso.js).
ALTER TABLE uso_diario
  ADD COLUMN grasa integer NOT NULL DEFAULT 0 CHECK (grasa >= 0);
