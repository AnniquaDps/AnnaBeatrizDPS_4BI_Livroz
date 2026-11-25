import { HttpError } from '../utils/http.js';
export function erros(e, req, res, next) {
    if (res.headersSent)
        return next(e);
    if (e instanceof HttpError)
        return res.status(e.status).json({ erro: e.message, codigo: e.code });
    if (e.type === 'entity.parse.failed')
        return res.status(400).json({ erro: 'JSON inválido' });
    if (e.type === 'entity.too.large')
        return res.status(413).json({ erro: 'Corpo muito grande' });
    const mapa = { 23505: 'Registro duplicado ou operação já ativa', 23503: 'Registro possui vínculos ou referência inválida', 23514: 'Restrição de integridade', '23P01': 'Intervalos sobrepostos', P0001: 'Operação rejeitada pela integridade do banco', 40001: 'Conflito de concorrência; tente novamente', '40P01': 'Conflito de concorrência; tente novamente', '22P02': 'Valor inválido', '55P03': 'Registro ocupado; tente novamente' };
    if (mapa[e.code])
        return res.status(e.code === '22P02' ? 400 : 409).json({ erro: mapa[e.code], codigo: e.code });
    console.error(e);
    res.status(500).json({ erro: 'Erro interno' });
}
