// Claude, con clave de Anthropic o en Vertex AI (cuenta de servicio). Misma forma de pedido para los dos.
const { AnthropicError, APIError } = require('@anthropic-ai/sdk');
const { zodOutputFormat } = require('@anthropic-ai/sdk/helpers/zod');
const {
  esquemaSalidaCoach,
  esquemaSalidaConsejo,
  esquemaSalidaFoto,
  esquemaSalidaGrasa,
  esquemaSalidaTabla,
} = require('./esquemas');
const {
  SISTEMA_COACH,
  SISTEMA_CONSEJO,
  SISTEMA_FOTO,
  SISTEMA_TEXTO,
  SISTEMA_TABLA,
  TEXTO_TABLA,
  SISTEMA_GRASA,
  TEXTO_GRASA,
  MANUAL_COACH,
  contextoCoach,
  textoFoto,
  textoTexto,
} = require('./prompts');
const { PEDIDO_CONSEJO, contextoConsejo } = require('./consejo');
const { TEXTO_CATALOGO } = require('./catalogo');
const { TEXTO_CASEROS } = require('./caseros');
const { ErrorIa, historialDesdeUsuario } = require('./proveedor');

const ESPERA_MS = 60 * 1000;
const MAXIMO_TOKENS = 16000;

// Devuelve una función modelo -> cliente (el mismo para todos los modelos).
// Sin respaldo: si el modelo rechaza el pedido, se devuelve el error (no se reintenta con otro modelo).
// Con vertex no hay clave: el SDK usa Application Default Credentials (google-auth-library).
// El mismo límite de tiempo y reintento con o sin Vertex. extra: opciones del SDK para los tests (fetch, authClient).
function crearClientesClaude({ clave, vertex }, extra = {}) {
  const opciones = { ...extra, timeout: ESPERA_MS, maxRetries: 1 };
  let cliente;
  return () => {
    if (!cliente) {
      if (vertex) {
        const { AnthropicVertex } = require('@anthropic-ai/vertex-sdk');
        cliente = new AnthropicVertex({ ...opciones, projectId: vertex.proyecto, region: vertex.region });
      } else {
        const { default: Anthropic } = require('@anthropic-ai/sdk');
        cliente = new Anthropic({ ...opciones, apiKey: clave });
      }
    }
    return cliente;
  };
}

function esErrorDeEsquema(error) {
  return (
    error instanceof AnthropicError &&
    !(error instanceof APIError) &&
    error.message.startsWith('Failed to parse structured output')
  );
}

function leerRespuesta(respuesta) {
  if (respuesta.stop_reason === 'refusal') throw new ErrorIa('rechazo', 'Claude no respondió (rechazo)');
  if (respuesta.stop_reason === 'max_tokens') throw new ErrorIa('incompleta', 'Claude cortó la respuesta');
  if (!respuesta.parsed_output) throw new ErrorIa('formato', 'Claude no devolvió el JSON pedido');
  const uso = respuesta.usage ?? {};
  return {
    datos: respuesta.parsed_output,
    uso: {
      // entrada es el total; cacheLectura y cacheEscritura son la parte que se leyó o se escribió en la caché.
      entrada: (uso.input_tokens ?? 0) + (uso.cache_creation_input_tokens ?? 0) + (uso.cache_read_input_tokens ?? 0),
      cacheLectura: uso.cache_read_input_tokens ?? 0,
      cacheEscritura: uso.cache_creation_input_tokens ?? 0,
      salida: uso.output_tokens ?? 0,
    },
    modelo: respuesta.model,
  };
}

// clientePara: modelo -> cliente de Anthropic (o uno falso en los tests).
function crearProveedorClaude({ clientePara, modeloFoto, modeloCoach, nombre = 'claude' }) {
  async function pedir(modelo, system, messages, esquema) {
    let respuesta;
    try {
      respuesta = await clientePara(modelo).messages.parse({
        model: modelo,
        max_tokens: MAXIMO_TOKENS,
        system,
        messages,
        output_config: { format: zodOutputFormat(esquema) },
      });
    } catch (error) {
      // El SDK valida el JSON contra el esquema: si no cierra, es un error de formato. Las versiones
      // nuevas del SDK lo envuelven en un AnthropicError sin estado HTTP ("Failed to parse structured output").
      if (error instanceof SyntaxError || error?.name === 'ZodError' || esErrorDeEsquema(error)) {
        throw new ErrorIa('formato', 'Claude no devolvió el JSON pedido');
      }
      throw error;
    }
    return leerRespuesta(respuesta);
  }

  return {
    nombre,
    analizarFoto(imagen, { comida = null } = {}) {
      const messages = [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imagen.toString('base64') } },
            { type: 'text', text: textoFoto(comida) },
          ],
        },
      ];
      // Instrucciones y lista de caseros son fijas: el punto de caché va al final de la lista.
      const system = [
        { type: 'text', text: SISTEMA_FOTO },
        { type: 'text', text: TEXTO_CASEROS, cache_control: { type: 'ephemeral' } },
      ];
      return pedir(modeloFoto, system, messages, esquemaSalidaFoto);
    },
    analizarTexto(texto, { comida = null } = {}) {
      const messages = [{ role: 'user', content: [{ type: 'text', text: textoTexto(texto, comida) }] }];
      const system = [
        { type: 'text', text: SISTEMA_TEXTO },
        { type: 'text', text: TEXTO_CASEROS, cache_control: { type: 'ephemeral' } },
      ];
      return pedir(modeloFoto, system, messages, esquemaSalidaFoto);
    },
    leerTabla(imagen) {
      const messages = [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imagen.toString('base64') } },
            { type: 'text', text: TEXTO_TABLA },
          ],
        },
      ];
      // Las instrucciones son cortas (menos que el mínimo para cachear): van sin punto de caché.
      return pedir(modeloFoto, [{ type: 'text', text: SISTEMA_TABLA }], messages, esquemaSalidaTabla);
    },
    estimarGrasa(frente, costado) {
      const foto = (imagen) => ({
        type: 'image',
        source: { type: 'base64', media_type: 'image/jpeg', data: imagen.toString('base64') },
      });
      const messages = [{ role: 'user', content: [foto(frente), foto(costado), { type: 'text', text: TEXTO_GRASA }] }];
      return pedir(modeloFoto, [{ type: 'text', text: SISTEMA_GRASA }], messages, esquemaSalidaGrasa);
    },
    responderCoach(mensajes, contexto) {
      const messages = historialDesdeUsuario(mensajes).map((m) => ({
        role: m.rol === 'usuario' ? 'user' : 'assistant',
        content: m.texto,
      }));
      // Instrucciones, manual y catálogo son fijos: el punto de caché va al final del catálogo, así se
      // reusan entre pedidos (y entre usuarios). El contexto cambia en cada pedido y va después.
      const system = [
        { type: 'text', text: SISTEMA_COACH },
        { type: 'text', text: MANUAL_COACH },
        { type: 'text', text: TEXTO_CATALOGO, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: contextoCoach(contexto) },
      ];
      return pedir(modeloCoach, system, messages, esquemaSalidaCoach);
    },
    darConsejo(contexto, opciones) {
      // El mismo prefijo cacheado que el chat (instrucciones, manual y catálogo); lo del consejo va después.
      const system = [
        { type: 'text', text: SISTEMA_COACH },
        { type: 'text', text: MANUAL_COACH },
        { type: 'text', text: TEXTO_CATALOGO, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: SISTEMA_CONSEJO },
        { type: 'text', text: contextoConsejo(contexto, opciones) },
      ];
      const messages = [{ role: 'user', content: PEDIDO_CONSEJO }];
      return pedir(modeloCoach, system, messages, esquemaSalidaConsejo);
    },
  };
}

module.exports = { crearClientesClaude, crearProveedorClaude };
