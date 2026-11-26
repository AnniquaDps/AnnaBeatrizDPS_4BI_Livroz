import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
export const env = process.env;
export function validarAmbiente() {
    if (!env.DATABASE_URL)
        throw new Error('DATABASE_URL obrigatória');
    if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32 || env.AUTH_SECRET.startsWith('SUBSTITUIR_'))
        throw new Error('AUTH_SECRET deve ter pelo menos 32 caracteres');
}
