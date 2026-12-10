-- "Reportar respuesta" de la IA (POST /reportes): cuántos reportes mandó cada dispositivo por día, con su propio
-- límite (LIMITE_REPORTES_DIA en src/reportes.js). Solo el número: el reporte va por mail y no se guarda acá.
ALTER TABLE uso_diario
  ADD COLUMN reportes integer NOT NULL DEFAULT 0 CHECK (reportes >= 0);
