import { randomBytes, createHash } from 'node:crypto';
import { assert, email, text, hash, verify, password } from '../../domain/rules.js';

const digest = t => createHash('sha256').update(t).digest('hex');

export function auth(r) {
    return {
        async register(b) {
            const cedula = text(b.cedula, 'Cédula', 10);
            assert(/^\d{10}$/.test(cedula), 'Cédula debe contener 10 dígitos');
            return r.createAccount({
                email: email(b.email),
                name: text(b.name, 'Nombre'),
                cedula,
                passwordHash: await hash(b.password),
                role: 'usuario',
                status: 'pendiente'
            });
        },
        async login(b) {
            const a = await r.accountByEmail(email(b.email));
            assert(a && await verify(b.password, a.passwordHash), 'Credenciales incorrectas', 401);
            const token = randomBytes(32).toString('hex');
            await r.session({
                token: digest(token),
                account: a._id,
                expires: new Date(Date.now() + 8 * 3600000)
            });
            return {
                token,
                role: a.role,
                status: a.status
            };
        },
        async authenticate(token) {
            assert(typeof token === 'string' && /^[a-f0-9]{64}$/.test(token), 'Sesión requerida', 401);
            const a = await r.sessionAccount(digest(token));
            assert(a, 'Sesión inválida o vencida', 401);
            return a;
        },
        async logout(token) {
            await r.deleteSession(digest(token));
        },
        async seed(emailValue, pw) {
            password(pw);
            const e = email(emailValue);
            const existing = await r.accountByEmail(e);
            if (existing) {
                assert(existing.role === 'admin', 'Correo inicial ya ocupado', 409);
                return;
            }
            await r.createAccount({
                email: e,
                name: 'Administrador inicial',
                passwordHash: await hash(pw),
                role: 'admin',
                status: 'aprobado'
            });
        }
    };
}
