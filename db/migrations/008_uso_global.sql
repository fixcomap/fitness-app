-- Tope global de la IA: cuántos pedidos de IA se hicieron por día entre todos los dispositivos (día de Argentina).
-- Es la red de seguridad del gasto: los límites por dispositivo se esquivan inventando IDs, este no.
-- El tope sale de IA_TOPE_DIA (ver apps/api/src/ia/config.js).
CREATE TABLE uso_global (
  fecha      date PRIMARY KEY,
  pedidos_ia integer NOT NULL DEFAULT 0 CHECK (pedidos_ia >= 0)
);
