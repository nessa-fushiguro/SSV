import { Router } from 'express';
import { controller as c } from '../controllers/index.js';
import { requireAuth } from '../middlewares/auth.js';

export function routes(auth, o) {
    const r = Router();
    r.post('/auth/register', c((a, b) => auth.register(b), 201));
    r.post('/auth/login', c((a, b) => auth.login(b)));
    r.use(requireAuth(auth));
    r.get('/auth/me', c(a => a));
    r.post('/auth/logout', c((a, b, p, q, req) => auth.logout(req.token)));
    const list = [['get', '/afiliados', 'users'], ['patch', '/afiliados/:id', 'reviewUser'], ['get', '/clinicas', 'clinics'], ['post', '/clinicas', 'createClinic', 201], ['get', '/especialistas', 'specialists'], ['post', '/especialistas', 'createSpecialist', 201], ['post', '/asignaciones', 'link', 201], ['post', '/horarios', 'addSchedule', 201], ['get', '/horarios', 'schedules'], ['post', '/pagos', 'submitPayment', 201], ['get', '/pagos', 'payments'], ['get', '/pagos/:id/comprobante', 'proof'], ['patch', '/pagos/:id', 'reviewPayment'], ['get', '/disponibilidad', 'available'], ['post', '/citas', 'book', 201], ['get', '/citas', 'appointments']];
    for (const [method, path, fn, status] of list)
        r[method](path, c((a, b, p, q) => o[fn](a, b, method === 'get' && !path.includes(':') ? q : p), status));
    return r;
}
