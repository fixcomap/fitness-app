// Gemini, con clave (Gemini API) o en Vertex AI (cuenta de servicio). Mismo SDK para los dos.
const {
  esquemaSalidaCoach,
  esquemaSalidaConsejo,
  esquemaSalidaFoto,
  esquemaSalidaGrasa,
  esquemaSalidaTabla,
  jsonSchema,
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
const { TEXTO_CASEROS } = require('./caseros');
const { PEDIDO_CONSEJO, contextoConsejo } = require('./consejo');
const { TEXTO_CATALOGO } = require('./catalogo');
const { ErrorIa, historialDesdeUsuario } = require('./proveedor');

const ESPERA_MS = 60 * 1000;

function crearClienteGemini({ clave, vertex }) {
  const { GoogleGenAI } = require('@google/genai');
  const http = { timeout: ESPERA_MS };
  return vertex
    ? new GoogleGenAI({ vertexai: true, project: vertex.proyecto, location: vertex.region, httpOptions: http })
    : new GoogleGenAI({ apiKey: clave, httpOptions: http });
}

function leerRespuesta(respuesta, modelo) {
  const candidato = respuesta.candidates?.[0];
  if (!candidato || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(candidato.finishReason)) {
    throw new ErrorIa('rechazo', `Gemini no respondió (${candidato?.finishReason ?? 'sin candidatos'})`);
  }
  if (candidato.finishReason === 'MAX_TOKENS') throw new ErrorIa('incompleta', 'Gemini cortó la respuesta');
  let datos;
  try {
    datos = JSON.parse(respuesta.text ?? '');
  } catch {
    throw new ErrorIa('formato', 'Gemini no devolvió JSON');
  }
  const uso = respuesta.usageMetadata ?? {};
  return {
    datos,
    uso: {
      // promptTokenCount ya incluye los tokens que salieron de la caché implícita.
      entrada: uso.promptTokenCount ?? 0,
      cacheLectura: uso.cachedContentTokenCount ?? 0,
      cacheEscritura: 0,
      salida: (uso.candidatesTokenCount ?? 0) + (uso.thoughtsTokenCount ?? 0),
    },
    modelo,
  };
}

// cliente: un GoogleGenAI (o uno falso en los tests).
function crearProveedorGemini({ cliente, modeloFoto, modeloCoach, nombre = 'gemini' }) {
  async function pedir(modelo, sistema, contents, esquema) {
    const respuesta = await cliente.models.generateContent({
      model: modelo,
      contents,
      config: {
        systemInstruction: sistema,
        responseMimeType: 'application/json',
        responseJsonSchema: jsonSchema(esquema),
      },
    });
    return leerRespuesta(respuesta, modelo);
  }

  return {
    nombre,
    analizarFoto(imagen, { comida = null } = {}) {
      const contents = [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: 'image/jpeg', data: imagen.toString('base64') } },
            { text: textoFoto(comida) },
          ],
        },
      ];
      // Instrucciones y lista de caseros fijas: Gemini reusa el prefijo repetido.
      return pedir(modeloFoto, `${SISTEMA_FOTO}\n\n${TEXTO_CASEROS}`, contents, esquemaSalidaFoto);
    },
    analizarTexto(texto, { comida = null } = {}) {
      const contents = [{ role: 'user', parts: [{ text: textoTexto(texto, comida) }] }];
      return pedir(modeloFoto, `${SISTEMA_TEXTO}\n\n${TEXTO_CASEROS}`, contents, esquemaSalidaFoto);
    },
    leerTabla(imagen) {
      const contents = [
        {
          role: 'user',
          parts: [{ inlineData: { mimeType: 'image/jpeg', data: imagen.toString('base64') } }, { text: TEXTO_TABLA }],
        },
      ];
      return pedir(modeloFoto, SISTEMA_TABLA, contents, esquemaSalidaTabla);
    },
    estimarGrasa(frente, costado) {
      const foto = (imagen) => ({ inlineData: { mimeType: 'image/jpeg', data: imagen.toString('base64') } });
      const contents = [{ role: 'user', parts: [foto(frente), foto(costado), { text: TEXTO_GRASA }] }];
      return pedir(modeloFoto, SISTEMA_GRASA, contents, esquemaSalidaGrasa);
    },
    responderCoach(mensajes, contexto) {
      const contents = historialDesdeUsuario(mensajes).map((m) => ({
        role: m.rol === 'usuario' ? 'user' : 'model',
        parts: [{ text: m.texto }],
      }));
      // Gemini cachea solo los prefijos repetidos: instrucciones, manual y catálogo primero, el contexto al final.
      const sistema = `${SISTEMA_COACH}\n\n${MANUAL_COACH}\n\n${TEXTO_CATALOGO}\n\n${contextoCoach(contexto)}`;
      return pedir(modeloCoach, sistema, contents, esquemaSalidaCoach);
    },
    darConsejo(contexto, opciones) {
      // El mismo prefijo que el chat, para que Gemini lo reuse; lo del consejo va al final.
      const sistema = `${SISTEMA_COACH}\n\n${MANUAL_COACH}\n\n${TEXTO_CATALOGO}\n\n${SISTEMA_CONSEJO}\n\n${contextoConsejo(contexto, opciones)}`;
      const contents = [{ role: 'user', parts: [{ text: PEDIDO_CONSEJO }] }];
      return pedir(modeloCoach, sistema, contents, esquemaSalidaConsejo);
    },
  };
}

module.exports = { crearClienteGemini, crearProveedorGemini };
