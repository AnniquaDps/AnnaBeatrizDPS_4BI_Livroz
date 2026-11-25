import pg from 'pg';
import { env } from './config/env.js';
pg.types.setTypeParser(1082, v => v);
export const pool = new pg.Pool({ connectionString: env.DATABASE_URL, options: '-c timezone=America/Sao_Paulo', max: 10 });
export async function tx(usuario, fn) {
    const c = await pool.connect();
    try {
        await c.query('BEGIN');
        await c.query("SET LOCAL lock_timeout='10s'");
        if (usuario)
            await c.query('SELECT id_usuario FROM usuarios WHERE id_usuario=$1 FOR UPDATE', [usuario]);
        const result = await fn(c);
        await c.query('COMMIT');
        return result;
    }
    catch (e) {
        try {
            await c.query('ROLLBACK');
        }
        catch { /* A conexão pode ter sido perdida. */ }
        throw e;
    }
    finally {
        c.release();
    }
}
