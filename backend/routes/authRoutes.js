const express = require('express');
const { rateLimit } = require('express-rate-limit');
const authController = require('../controllers/authController.js');
const recuperacaoController = require('../controllers/recuperacaoController.js');
const autenticar = require('../middlewares/authMiddleware.js');

const router = express.Router();
const limitarLogin = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { mensagem: 'Muitas tentativas. Tente novamente mais tarde.' }
});

router.post('/login', limitarLogin, authController.login);
router.post('/logout', authController.logout);
router.get('/me', autenticar, authController.me);

// Limites adicionais por IP; o controller também limita por endereço de e-mail.
const limitarEnvios = rateLimit({
    windowMs: 60 * 60 * 1000, limit: 20,
    standardHeaders: 'draft-7', legacyHeaders: false,
    message: { mensagem: 'Muitos pedidos de código. Tente mais tarde.' }
});
const limitarConfirmacoes = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 30,
    standardHeaders: 'draft-7', legacyHeaders: false,
    message: { mensagem: 'Muitas tentativas. Tente mais tarde.' }
});
router.post('/cadastro/solicitar-codigo', limitarEnvios, authController.solicitarCodigo);
router.post('/cadastro/reenviar-codigo', limitarEnvios, authController.reenviarCodigo);
router.post('/cadastro/confirmar', limitarConfirmacoes, authController.confirmarCadastro);

router.post('/esqueci-senha', limitarEnvios, recuperacaoController.solicitar);
router.post('/reenviar-codigo-recuperacao', limitarEnvios, recuperacaoController.reenviar);
router.post('/verificar-codigo-recuperacao', limitarConfirmacoes, recuperacaoController.verificar);
router.post('/redefinir-senha', limitarConfirmacoes, recuperacaoController.redefinir);

module.exports = router;
