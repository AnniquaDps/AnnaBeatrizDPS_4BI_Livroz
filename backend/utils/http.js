export class HttpError extends Error {
    constructor(status, message, code = 'REGRA_NEGOCIO') { super(message); this.status = status; this.code = code; }
}
export function exigir(ok, msg, status = 422) { if (!ok)
    throw new HttpError(status, msg); }
export function id(v) { exigir((typeof v === 'string' || Number.isSafeInteger(v)) && /^[1-9]\d{0,18}$/.test(String(v)) && BigInt(v) <= 9223372036854775807n, 'Identificador inválido', 400); return String(v); }
export function inteiro(v, min = 0, max = 2147483647) { exigir(Number.isInteger(v) && v >= min && v <= max, 'Número inteiro inválido'); return v; }
export function texto(v, obrigatorio = false, max = 10000) { if (v == null && !obrigatorio)
    return null; exigir(typeof v === 'string' && v.length <= max && (!obrigatorio || v.trim().length > 0), 'Texto inválido'); return v.trim(); }
export function escolha(v, opcoes) { exigir(opcoes.includes(v), 'Valor inválido: ' + String(v)); return v; }
export function booleano(v) { exigir(typeof v === 'boolean', 'Booleano inválido'); return v; }
export function hoje() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
export function data(v) { exigir(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v), 'Data inválida'); const d = new Date(v + 'T00:00:00Z'); exigir(v.slice(0, 4) !== '0000' && Number.isFinite(+d) && d.toISOString().slice(0, 10) === v && v <= hoje(), 'Data inválida ou futura'); return v; }
export function confirmacao(b) { exigir(b.confirmar === true, 'Confirmação necessária', 409); }
export async function um(c, sql, p = []) { const r = await c.query(sql, p); exigir(r.rowCount === 1, 'Registro não encontrado', 404); return r.rows[0]; }
export async function linhas(c, sql, p = []) { return (await c.query(sql, p)).rows; }
export function rota(fn, status = 200) { return async (req, res) => res.status(status).json(await fn(req)); }
export function campos(b, permitidos) { exigir(b && typeof b === 'object' && !Array.isArray(b), 'Objeto JSON obrigatório', 400); for (const k of Object.keys(b))
    exigir(permitidos.includes(k), 'Campo desconhecido: ' + k, 400); }
