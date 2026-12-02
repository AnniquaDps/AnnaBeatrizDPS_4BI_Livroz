const express = require('express');
const autenticar = require('../middlewares/authMiddleware.js');
const objetivos = require('../controllers/objetivosController.js');
const router = express.Router();
router.get('/', autenticar, objetivos.listar);
router.post('/', autenticar, objetivos.criar);
router.patch('/:id', autenticar, objetivos.alterar);
router.delete('/:id', autenticar, objetivos.excluir);
module.exports = router;
