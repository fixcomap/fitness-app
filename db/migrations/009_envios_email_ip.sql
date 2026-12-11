-- Límite de códigos por IP, contado en la base (el limitador en memoria es por instancia de Cloud Run): de qué IP
-- se pidió cada código, como HMAC con AUTH_SECRETO (nunca la IP en claro). En IPv6 cuenta la red /64, que es lo
-- que suele tener cada conexión. NULL en los envíos que no son códigos (los reportes de la IA) y en los anteriores.
ALTER TABLE envios_email ADD COLUMN ip_hmac bytea;
CREATE INDEX envios_email_ip ON envios_email (ip_hmac, enviado) WHERE ip_hmac IS NOT NULL;
