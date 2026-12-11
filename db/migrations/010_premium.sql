-- Premium verificado en la API: lo que dijo el webhook de RevenueCat de cada cliente. cliente es el app_user_id de
-- RevenueCat (el anónimo, $RCAnonymousID:…, o el id de la cuenta de UnaMás) o uno de sus alias: cada uno tiene su
-- fila, así la app puede mandar cualquiera. Premium vale si activo y no venció (vence NULL: sin vencimiento).
CREATE TABLE premium (
  cliente     text        PRIMARY KEY CHECK (length(cliente) BETWEEN 1 AND 200),
  activo      boolean     NOT NULL,
  vence       timestamptz,
  -- event_timestamp_ms del último evento aplicado: uno más viejo que llega tarde no pisa a uno nuevo.
  evento_ms   bigint      NOT NULL,
  actualizado timestamptz NOT NULL DEFAULT now()
);
