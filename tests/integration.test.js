import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { disconnect } from '../src/persistence/config/mongodb.js';
import { connectTestDatabase, clearTestDatabase } from './mongodb.js';
import { repo } from '../src/persistence/repositories/index.js';
import { auth } from '../src/application/use-cases/auth.js';
import { createApp } from '../src/app.js';
test('Las suites no aceptan la base principal', async () => {
    await assert.rejects(connectTestDatabase('mongodb://127.0.0.1:27017/ssv'), /base exclusiva/);
});

test('HTTP + MongoDB: cinco flujos, restricciones concurrentes y persistencia', async () => {
    let server;
    let connected = false;
    const now = () => new Date('2026-06-30T04:45:00Z'); // 29 de junio, 23:45 en Ecuador
    const closeServer = () => new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    async function startServer() {
        server = createApp(repo, { now }).listen(0, '127.0.0.1');
        await once(server, 'listening');
    }
    const origin = () => `http://127.0.0.1:${server.address().port}`;
    try {
        await connectTestDatabase();
        connected = true;
        await clearTestDatabase();
        await auth(repo).seed('admin@ssv.test', 'Demo12345');
        await startServer();
        const page = await fetch(origin());
        assert.equal(page.status, 200);
        assert.match(await page.text(), /id="register"/);
        for (const asset of ['/app.js', '/style.css']) {
            const response = await fetch(origin() + asset);
            assert.equal(response.status, 200);
            assert.ok((await response.text()).length > 0);
        }
        async function req(method, path, body, token, status = 200) {
            const res = await fetch(origin() + '/api' + path, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { Authorization: 'Bearer ' + token } : {})
                },
                ...(body ? { body: JSON.stringify(body) } : {})
            });
            const data = await res.json();
            if (status !== null)
                assert.equal(res.status, status, `${method} ${path}: ${data.error ?? 'respuesta inesperada'}`);
            return {
                status: res.status,
                data
            };
        }
        const login = async (email) => (await req('POST', '/auth/login', {
            email,
            password: 'Demo12345'
        })).data.token;
        const admin = await login('admin@ssv.test');
        await req('GET', '/auth/me', null, null, 401);
        await req('POST', '/auth/login', { email: 'admin@ssv.test', password: 'Incorrecta123' }, null, 401);
        const users = [];
        for (let i = 0; i < 2; i++) {
            const b = {
                name: 'Usuario ' + i,
                cedula: '123456789' + i,
                email: `u${i}@ssv.test`,
                password: 'Demo12345',
                role: 'admin',
                status: 'aprobado'
            };
            const u = (await req('POST', '/auth/register', b, null, 201)).data;
            assert.equal(u.role, 'usuario');
            assert.equal(u.status, 'pendiente');
            assert.equal(u.passwordHash, undefined);
            await req('POST', '/auth/register', b, null, 409);
            await req('POST', '/auth/register', { ...b, email: `otro${i}@ssv.test` }, null, 409);
            const token = await login(b.email);
            await req('POST', '/pagos', {}, token, 403);
            await req('PATCH', '/afiliados/' + u._id, { status: 'aprobado' }, token, 403);
            await req('PATCH', '/afiliados/' + u._id, { status: 'aprobado' }, admin);
            await req('PATCH', '/afiliados/' + u._id, { status: 'rechazado' }, admin, 409);
            assert.equal((await req('GET', '/auth/me', null, token)).data.status, 'aprobado');
            users.push(token);
        }
        const c = (await req('POST', '/clinicas', {
            name: 'Clínica demo',
            address: 'Centro',
            start: '08:00',
            end: '17:00'
        }, admin, 201)).data;
        const s = (await req('POST', '/especialistas', {
            name: 'Especialista demo',
            email: 'med@ssv.test',
            password: 'Demo12345',
            specialty: 'General'
        }, admin, 201)).data;
        const med = await login('med@ssv.test');
        const day = '2026-06-30';
        const schedule = { clinic: c._id, date: day, start: '09:00', end: '09:20', duration: 20 };
        await req('POST', '/horarios', schedule, med, 403);
        await req('POST', '/horarios', schedule, users[0], 403);
        await req('POST', '/clinicas', {}, med, 403);
        await req('POST', '/asignaciones', {
            clinic: c._id,
            specialist: s._id
        }, admin, 201);
        await req('POST', '/asignaciones', {
            clinic: c._id,
            specialist: s._id
        }, admin, 409);
        await req('POST', '/horarios', { ...schedule, start: '07:40', end: '08:00' }, med, 400);
        await req('POST', '/horarios', { ...schedule, date: '2026-06-29' }, med, 400);
        const scheduleRace = await Promise.all([schedule, schedule].map(b => req('POST', '/horarios', b, med, null)));
        assert.deepEqual(scheduleRace.map(x => x.status).sort(), [201, 409]);
        const booking = {
            clinic: c._id.toUpperCase(),
            specialist: s._id.toUpperCase(),
            date: day,
            start: '09:00'
        };
        const available = (token, specialist = booking.specialist) => req('GET', '/disponibilidad?' + new URLSearchParams({
            clinic: booking.clinic, specialist, date: day
        }), null, token);
        assert.deepEqual((await available(users[0])).data, [{ start: '09:00', end: '09:20' }]);
        await req('POST', '/citas', booking, users[0], 403);
        const proof = 'data:application/pdf;base64,QQ==';
        const payment = { amount: 25, proof, reference: 'REF0' };
        await req('POST', '/pagos', { ...payment, amount: 1e-10 }, users[0], 400);
        await req('POST', '/pagos', { ...payment, proof: 'data:application/pdf;base64,Q' }, users[0], 400);
        await req('POST', '/pagos', { ...payment, proof: `data:image/png;base64,${Buffer.alloc(1000001).toString('base64')}` }, users[0], 400);
        for (let i = 0; i < 2; i++) {
            const p = (await req('POST', '/pagos', {
                ...payment,
                reference: 'REF' + i
            }, users[i], 201)).data;
            assert.equal(p.period, '2026-06');
            assert.equal(p.proof, undefined);
            await req('POST', '/pagos', { ...payment, reference: ` ref${i} ` }, users[i], 409);
            await req('GET', '/pagos/' + p._id + '/comprobante', null, users[i], 403);
            assert.deepEqual((await req('GET', '/pagos/' + p._id + '/comprobante', null, admin)).data, { proof });
            await req('PATCH', '/pagos/' + p._id, { status: 'aprobado' }, users[i], 403);
            await req('PATCH', '/pagos/' + p._id, { status: 'aprobado' }, admin);
            assert.equal((await req('GET', '/pagos', null, users[i])).data[0].proof, undefined);
        }
        const secondPayment = (await req('POST', '/pagos', { ...payment, reference: 'REINTENTO' }, users[0], 201)).data;
        await req('PATCH', '/pagos/' + secondPayment._id, { status: 'aprobado' }, admin, 409);
        await req('PATCH', '/pagos/' + secondPayment._id, { status: 'rechazado' }, admin);
        await req('POST', '/citas', { ...booking, date: '2026-07-01' }, users[0], 400);
        await req('POST', '/citas', { ...booking, start: '09:01' }, users[0], 404);
        const results = await Promise.all(users.map(t => req('POST', '/citas', booking, t, null)));
        assert.deepEqual(results.map(x => x.status).sort(), [201, 409]);
        const winner = users[results.findIndex(x => x.status === 201)];
        const loser = users.find(t => t !== winner);
        const appointment = results.find(x => x.status === 201).data;
        assert.equal(appointment.minutes, undefined);
        assert.deepEqual((await available(loser)).data, []);
        assert.equal((await req('GET', '/citas', null, med)).data.length, 1);
        assert.deepEqual((await req('GET', '/citas', null, loser)).data, []);

        const other = (await req('POST', '/especialistas', {
            name: 'Segundo especialista', email: 'med2@ssv.test', password: 'Demo12345', specialty: 'General'
        }, admin, 201)).data;
        await req('POST', '/asignaciones', { clinic: c._id, specialist: other._id }, admin, 201);
        const med2 = await login('med2@ssv.test');
        await req('POST', '/horarios', { ...schedule, start: '09:10', end: '09:30', duration: 10 }, med2, 201);
        assert.deepEqual((await available(winner, other._id)).data, [{ start: '09:20', end: '09:30' }]);
        assert.equal((await available(loser, other._id)).data.length, 2);
        await req('POST', '/citas', { ...booking, specialist: other._id, start: '09:10' }, winner, 409);
        await req('POST', '/auth/logout', null, loser);
        await req('GET', '/auth/me', null, loser, 401);

        await closeServer();
        await disconnect();
        await connectTestDatabase();
        await startServer();
        assert.deepEqual((await req('GET', '/citas', null, winner)).data.map(x => x._id), [appointment._id]);
        assert.equal((await req('GET', '/pagos', null, winner)).data.filter(x => x.status === 'aprobado').length, 1);
    }
    finally {
        try {
            if (server?.listening)
                await closeServer();
            if (connected)
                await clearTestDatabase();
        }
        finally {
            await disconnect();
        }
    }
});
