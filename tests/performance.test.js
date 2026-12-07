import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { disconnect } from '../src/persistence/config/mongodb.js';
import { connectTestDatabase, clearTestDatabase } from './mongodb.js';
import { repo } from '../src/persistence/repositories/index.js';
import { createApp } from '../src/app.js';
test('Registro HTTP: diez solicitudes secuenciales, máximo 2 segundos', async () => {
    let server;
    let connected = false;
    try {
        await connectTestDatabase();
        connected = true;
        await clearTestDatabase();
        server = createApp(repo).listen(0, '127.0.0.1');
        await once(server, 'listening');
        const times = [];
        for (let i = 0; i < 10; i++) {
            const start = performance.now();
            const r = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: 'Demo',
                    email: `perf${i}@ssv.test`,
                    cedula: '123456789' + i,
                    password: 'Demo12345'
                })
            });
            await r.json();
            times.push(performance.now() - start);
            assert.equal(r.status, 201);
        }
        console.log('Registro ms:', times.map(n => n.toFixed(1)).join(', '));
        assert.ok(Math.max(...times) <= 2000, 'Registro superó 2 segundos');
    }
    finally {
        try {
            if (server?.listening)
                await new Promise(r => server.close(r));
            if (connected)
                await clearTestDatabase();
        }
        finally {
            await disconnect();
        }
    }
});
