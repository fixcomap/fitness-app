// Rutas del usuario (identificado por el ID de dispositivo, sin login).
const express = require('express');
const { exigirDispositivo } = require('./uso');

function crearRutasUsuario({ uso }) {
  const router = express.Router();

  // "Borrar mis datos" en Perfil: borra todo lo que la API guarda de ese dispositivo
  // (la fila en usuarios y su uso diario). Responde 204 aunque no hubiera nada guardado.
  router.delete('/usuario', exigirDispositivo, async (req, res) => {
    await uso.borrar(req.usuario);
    res.status(204).end();
  });

  return router;
}

module.exports = { crearRutasUsuario };
