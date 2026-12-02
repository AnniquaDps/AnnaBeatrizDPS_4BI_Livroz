const express = require('express');
const autenticar = require('../middlewares/authMiddleware.js');
const estatisticasController = require('../controllers/estatisticasController.js');

const router = express.Router();
router.get('/resumo', autenticar, estatisticasController.resumo);
router.get('/evolucao', autenticar, estatisticasController.evolucao);
router.get('/preferencias', autenticar, estatisticasController.preferencias);
module.exports = router;
