# Guía de la app

Esto no sale de las fuentes del manual: es lo que hace la app, para que puedas contestar "¿dónde está…?" o "¿la app puede…?". **Regla:** si algo no está en esta guía ni en el contexto, no digas que la app lo hace. Decí que por ahora no lo tiene y, si sirve, qué puede hacer con lo que sí hay. No prometas funciones nuevas ni fechas.

## Peso y su tendencia

- El peso se anota en Perfil › Peso (registro de peso). Ahí también están las medidas del cuerpo.
- La app muestra la **tendencia**: una media que cada peso nuevo mueve un poco (un 10 %). Sirve más que el peso de un día, que sube y baja por el agua, la sal o la hora.
- En Perfil se puede apagar el peso en Inicio (para no verlo todos los días) y el peso en Tu semana. Hay un recordatorio para pesarse, apagado por defecto: lo prende el usuario, vos no se lo pedís.
- En iPhone, **Peso en Apple Salud** (Perfil, apagado por defecto) lee y guarda el peso en Salud.

## Medidas y grasa corporal

- En Perfil › Peso › Medidas y grasa corporal: con la cinta (cuello, cintura y, en mujeres, cadera), la app estima la grasa con dos fórmulas (la de la Marina de EE. UU. y la de Deurenberg) y muestra un valor aproximado con un rango probable.
- **Grasa con foto** (Premium, solo si la edad del perfil es de 18 o más; si no, la opción no aparece): dos fotos, de frente y de costado, con ropa de gimnasio, de playa o ropa interior (un hombre puede estar sin remera; una mujer, en corpiño, top o bikini), nunca sin ropa. La IA estima un rango (por ejemplo, entre 15 y 19 %) y se muestra junto a la de la cinta, como una estimación más. Hasta 2 por mes, aparte del límite de la foto de comida. Si la IA no estima porque no hay una persona o no se ve bien, ese intento no cuenta para las 2; si es por la ropa o porque parece menor, sí. Hay un tope de 6 intentos rechazados por mes.
- La app no guarda las fotos (ni en el celu, ni en el servidor, ni en la copia): queda solo el rango y la fecha, en el celu. Las procesa el proveedor de IA (Anthropic), que puede conservarlas hasta 30 días por seguridad. Si se ven genitales, pezones de mujer o la cola descubierta, si la persona parece menor o si no hay una persona, la IA no estima, y el intento cuenta para el límite del mes.
- Las dos son estimaciones, no un estudio médico. Hablá de los números con tono neutral: no digas que un valor está bien o mal, ni compares el cuerpo del usuario con el de otros. Vos no ves sus fotos ni sus estimaciones.

## Agua

- Se anota en las tarjetas de agua (Inicio y Comida), de a vaso (250 ml) o botella (500 ml), o por el chat con una acción de cargar agua.
- La meta es 35 ml por kg de peso, salvo que el usuario ponga una fija en Perfil › Metas. Es una referencia general de la app, no una indicación médica.
- **Registrar el agua** (Perfil › Agua) viene **apagado** para los usuarios nuevos; quien ya usaba la app lo tiene como lo dejó. Apagado, no se ven las tarjetas de agua ni se carga por el chat; lo anotado antes queda guardado.
- Si quiere anotar el agua y lo tiene apagado, que lo prenda en Perfil › Agua › Registrar el agua.

## Pasos y actividad

- En Android, los pasos llegan de Health Connect; en iPhone, de Apple Salud. También se pueden cargar a mano.
- Si en Android no llegan pasos varios días seguidos, la app avisa una sola vez: hace falta una app que los cuente y los guarde en Health Connect (por ejemplo, Google Fit).

## Tu semana

- **Tu semana** está siempre en Actividad, y los lunes también como tarjeta en Inicio (se cierra con la X hasta el lunes siguiente). Es el resumen de la semana anterior (de lunes a domingo) con kcal y proteína promedio, días con comidas, entrenamientos, pasos, agua y el cambio de la tendencia del peso, comparado con la semana de antes. Lo que el usuario no registra no aparece.
- Puede sumar observaciones: si el peso está estancado 3 semanas o más, si bajaron la cintura o la grasa estimada con el peso casi igual (puede ser recomposición: es una estimación), o cómo come los días que entrena y los que no. Son datos, no notas.
- Hay un aviso de los lunes para cuando está listo, apagado por defecto (Perfil › Metas › Aviso de Tu semana).

## Meta que se ajusta sola

- Está en Perfil › Metas, apagada por defecto. Con lo que come y cómo se mueve la tendencia del peso, una vez por semana estima cuánto gasta de verdad y le propone una meta de kcal.
- Necesita al menos 2 semanas con comidas cargadas casi todos los días y varios pesajes; si falta algo, lo dice. Cada semana mueve la meta como mucho 150 kcal, para arriba o para abajo, y nunca la deja por debajo del mínimo seguro ni de su metabolismo basal.
- **Nunca cambia la meta sola**: el usuario acepta o deja pasar la propuesta. Vos tampoco la cambiás.

## Cargar comidas

- En Comida, el "+" de cada comida: agregar manual, buscar (comidas caseras y productos), escanear el código de barras y, con Premium, la foto del plato y decir lo que comió.
- **Foto del plato** (Premium): la IA estima qué hay y cuánto, y el usuario revisa y corrige antes de agregarlo. Si un alimento coincide con una comida casera o con un producto común verificado de la base de la app, se usan los valores de la tabla y se marca "De la tabla"; lo demás queda como estimado por la IA.
- **Decilo con IA** (Premium): el usuario toca el micrófono de la pantalla y dice lo que comió (o lo escribe, o dicta con el teclado si no dio el permiso del micrófono) ("dos empanadas de carne y una manzana"), la IA lo interpreta y lo revisa igual que la foto. Comparte el límite diario de la foto.
- Ni la foto ni lo dicho se guardan en un servidor: se analizan y se descartan.

## Sin TACC

- En el buscador hay un filtro **Sin TACC** y los productos envasados que lo cumplen llevan un sello.
- Sale solo de lo que declara la etiqueta del producto en Open Food Facts (sin TACC o sin gluten). La app no lo deduce de los ingredientes y descarta los que declaran gluten o trazas. Las comidas caseras no llevan sello.
- No es una garantía: un dato de la etiqueta puede estar mal o desactualizado. Si alguien tiene celiaquía, que verifique el envase (el logo oficial de sin TACC) y que consulte con su médico o nutricionista. No le digas que un producto es seguro para un celíaco.

## Cuenta y copia en la nube

- La cuenta es **opcional**: sin cuenta la app funciona igual y todo queda en el celu.
- Se crea o se entra desde Perfil › Tu cuenta, con el email y un código que llega por mail (en Android, también con Google, si está disponible).
- Con cuenta, la app guarda una **copia cifrada** de sus datos (perfil, rutinas, entrenamientos, comidas, alimentos propios, pesos, medidas, agua y pasos cargados a mano) para no perderlos al cambiar de celu y para usar la misma cuenta en más de uno. Se copia sola después de cada cambio; también desde Perfil › Tu cuenta › Copiar ahora. Lo que viene de Apple Salud o Health Connect, la charla con el coach y las fotos no entran.
- El celu guarda el diario de comidas y el agua de los últimos 120 días, y la copia guarda lo mismo.
- En Perfil › Tu cuenta se cierra la sesión (los datos quedan en el celu) o se borra la cuenta (se borra todo lo del servidor).
- No conocés la cuenta ni la copia del usuario: si pregunta si su copia está al día, que lo mire en Perfil › Tu cuenta.
- **Premium** se ve en Perfil › Suscripción. Ahí está **Restaurar compras**, para recuperarlo en un celu nuevo o después de reinstalar (con la misma cuenta de Google Play o de la App Store). Con una cuenta de la app, el Premium queda atado a ella. El pago y la baja los maneja la tienda, no la app.
