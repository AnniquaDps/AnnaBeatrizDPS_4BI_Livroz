const express = require('express');
const autenticar = require('../middlewares/authMiddleware.js');
const catalogoController = require('../controllers/catalogoController.js');
const router = express.Router();
router.get('/obras', autenticar, catalogoController.listarObras);
for (const tipo of ['autores', 'categorias', 'editoras']) {
    router.get('/' + tipo, autenticar, catalogoController.listar(tipo));
    router.post('/' + tipo, autenticar, catalogoController.cadastrar(tipo));
}
module.exports = router;
