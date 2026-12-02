const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');
const multer = require('multer');
const pasta = path.resolve(__dirname, '../uploads/capas');
const origem = (process.env.API_PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 16 * 1024, parts: 3 } }).single('capa');
function receberCapa(req, res, next) {
    if (!req.is('multipart/form-data')) return next();
    upload(req, res, erro => {
        if (erro) return res.status(erro.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ mensagem: 'Envie uma imagem de até 5 MB e os dados do livro.' });
        if (!req.file) return res.status(400).json({ mensagem: 'Nenhum arquivo de capa foi recebido.' });
        try { req.body = JSON.parse(req.body.dados); }
        catch { return res.status(400).json({ mensagem: 'Dados do livro inválidos.' }); }
        next();
    });
}
async function prepararCapa(arquivo) {
    if (!arquivo) return null;
    try {
        const imagem = sharp(arquivo.buffer, { limitInputPixels: 25000000 });
        const meta = await imagem.metadata();
        if (!['jpeg', 'png', 'webp'].includes(meta.format)) throw new Error();
        return await imagem.rotate().resize({ width: 1200, height: 1800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
    } catch { throw Object.assign(new Error('Selecione uma imagem JPG, PNG ou WebP válida.'), { statusValidacao: 400 }); }
}
function urlArquivo(nome) { return `${origem}/api/livros/capas/${nome}`; }
async function salvarCapa(id, buffer) {
    const nome = `${id}-${randomUUID()}.webp`;
    await fs.mkdir(pasta, { recursive: true });
    const caminho = path.join(pasta, nome);
    try { await fs.writeFile(caminho, buffer, { flag: 'wx' }); }
    catch (erro) { if (erro.code !== 'EEXIST') await fs.unlink(caminho).catch(() => {}); throw erro; }
    return { caminho, url: urlArquivo(nome) };
}
async function removerCapa(arquivo) { if (arquivo) await fs.unlink(arquivo.caminho).catch(erro => console.error('Falha ao remover capa:', erro.code)); }
module.exports = { receberCapa, prepararCapa, salvarCapa, removerCapa, urlArquivo, pasta };
