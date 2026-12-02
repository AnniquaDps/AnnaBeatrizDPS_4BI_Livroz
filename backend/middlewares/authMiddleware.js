function autenticar(req, res, next) {
    if (!req.session || !req.session.id_usuario) {
        return res.status(401).json({ mensagem: 'Faça login para continuar.' });
    }
    next();
}

module.exports = autenticar;
