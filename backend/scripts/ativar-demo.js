import { randomBytes } from 'node:crypto';
import { pool, tx } from '../db.js';
import { senhaHash } from '../middlewares/auth.js';
try {
    if (process.env.NODE_ENV === 'production' || !process.argv.includes('--confirmar'))
        throw new Error('Somente ambiente de desenvolvimento; use --confirmar');
    const senha = randomBytes(18).toString('base64url');
    const result = await tx(null, c => c.query("UPDATE usuarios SET senha_hash=$1 WHERE email='demo@example.invalid' AND senha_hash='!login-desabilitado!' RETURNING email", [senhaHash(senha)]));
    if (result.rowCount !== 1)
        throw new Error('Conta demonstrativa ausente ou já ativada');
    console.log('E-mail: ' + result.rows[0].email + '\nSenha gerada (guarde em local seguro): ' + senha);
}
catch (e) {
    console.error(e.message);
    process.exitCode = 1;
}
finally {
    await pool.end();
}
